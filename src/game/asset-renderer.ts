import Phaser from 'phaser';
import { ConveyorRenderer } from './conveyor-renderer';
import type { Direction } from './automation';
import { CharacterRenderer } from './character-renderer';
import { RobotRenderer } from './robot-renderer';
type WorkerImage = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
import { ASSETS, assetPath, buildingAsset, fitSize, hasStaticFrame, textureKey, workerAsset, houseAssetId, type HouseAssetId, type AssetId } from './asset-catalog';
import { CONFIG as C } from './config';
import { terrainVariants } from './terrain';
import { TERRAIN, TERRAIN_RULES, terrainFallbacks } from './terrain-catalog';
import { rasterTerrain } from './terrain-raster';
import { discoverHouseVariants, houseVariantFallback } from './house-appearance';
import type { Simulation, Building, Point, Villager } from './model';

const files = new Set(Object.keys(import.meta.glob('/public/assets/**/*.png', { eager: true, query: '?url', import: 'default' })).map(path => path.replace('/public', '')));
const groundIds: AssetId[] = TERRAIN.map(entry => entry.id);
export class AssetRenderer {
  private logisticsImages={belt:new Map<number,Phaser.GameObjects.Image>(),arm:new Map<number,Phaser.GameObjects.Image>(),item:new Map<number,Phaser.GameObjects.Image>()};
  private buildingImages = new Map<number, Phaser.GameObjects.Image>();
  private workerImages = new Map<number, WorkerImage>();
  private cargoImages = new Map<number, Phaser.GameObjects.Image>();
  private terrainSeed: number | null = null;
  private terrainChunks: Phaser.GameObjects.Image[] = [];
  private terrainTextureKeys: string[] = [];
  private terrainBuildMs = 0;
  private terrainData: number[][] | null = null;
  private validHouseVariants: string[] = [];
  private houseCatalog = discoverHouseVariants(files);
  private characters: CharacterRenderer;
  private robots: RobotRenderer;
  private conveyors: ConveyorRenderer;
  constructor(private scene: Phaser.Scene) { this.characters = new CharacterRenderer(scene); this.robots = new RobotRenderer(scene); this.conveyors = new ConveyorRenderer(scene); }
  preload(): void {
    this.characters.preload(files);
    this.robots.preload(files);
    this.conveyors.preload();
    for (const id of Object.keys(ASSETS) as AssetId[]) {
      const path = assetPath(id, files);
      if (path) this.scene.load.image(textureKey(id), path);
    }
    for (const name of this.houseCatalog) if (name !== 'house.png') {
      this.scene.load.image(textureKey(houseAssetId(name)), `/assets/buildings/${name}`);
    }
  }
  prepare(simulation?: Simulation): void {
    for (const id of Object.keys(ASSETS) as AssetId[]) {
      if (!this.exists(id)) continue;
      const texture = this.scene.textures.get(textureKey(id));
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      const frame = texture.get();
      if (hasStaticFrame(id, frame.width, frame.height)) texture.add('still', 0, 0, 0, C.tile, C.tile);
    }
    this.validHouseVariants = this.houseCatalog.filter(name => {
      const key = textureKey(houseAssetId(name));
      if (!this.scene.textures.exists(key)) return false;
      const texture = this.scene.textures.get(key), frame = texture.get();
      if (frame.width !== 64 || frame.height !== 64) return false;
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      return true;
    });
    simulation?.setHouseVariants(this.validHouseVariants);
    this.characters.prepare();
    this.robots.prepare();
    this.conveyors.prepare();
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
    const started = performance.now();
    const fallback = terrainFallbacks(groundIds.map(id => this.terrainExists(id)));
    if (!fallback) return;
    const data = this.terrainData = terrainVariants(seed).map(row => row.map(index => fallback[index]));
    const scratch = document.createElement('canvas'); scratch.width = scratch.height = C.tile;
    const context = scratch.getContext('2d', { willReadFrequently: true })!;
    context.imageSmoothingEnabled = false;
    const sources = fallback.map(index => {
      context.clearRect(0, 0, C.tile, C.tile);
      context.drawImage(this.scene.textures.get(textureKey(groundIds[index])).getSourceImage() as HTMLImageElement, 0, 0);
      return context.getImageData(0, 0, C.tile, C.tile);
    });
    const renderer = this.scene.game.renderer;
    const maxPixels = renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer ? renderer.getMaxTextureSize() : 2048;
    const chunkTiles = Math.min(TERRAIN_RULES.transition.chunkTiles, Math.max(1, Math.floor(maxPixels / C.tile)));
    for (let y = 0; y < C.mapSize; y += chunkTiles) for (let x = 0; x < C.mapSize; x += chunkTiles) {
      const width = Math.min(chunkTiles, C.mapSize - x) * C.tile, height = Math.min(chunkTiles, C.mapSize - y) * C.tile;
      const key = `villaze:terrain-chunk:${x}:${y}`;
      const texture = this.scene.textures.createCanvas(key, width, height)!;
      texture.context.putImageData(new ImageData(rasterTerrain(data, sources, seed, x * C.tile, y * C.tile, width, height), width, height), 0, 0);
      texture.refresh(); texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.terrainTextureKeys.push(key);
      this.terrainChunks.push(this.scene.add.image(x * C.tile, y * C.tile, key).setOrigin(0).setDepth(0));
    }
    this.terrainBuildMs = performance.now() - started;
  }
  private clearTerrain(): void {
    for (const chunk of this.terrainChunks) chunk.destroy();
    for (const key of this.terrainTextureKeys) this.scene.textures.remove(key);
    this.terrainChunks = []; this.terrainTextureKeys = []; this.terrainData = null;
  }

  private image(images: Map<number, WorkerImage>, id: number, asset: AssetId | HouseAssetId, x: number, y: number, width: number, height: number, depth: number): void {
    const key = textureKey(asset), texture = this.scene.textures.get(key), frame = texture.has('still') ? 'still' : '__BASE';
    let image = images.get(id);
    if (!image) { image = this.scene.add.image(x, y, key, frame).setDepth(depth); images.set(id, image); }
    if (image.texture.key !== key || image.frame.name !== frame) image.setTexture(key, frame);
    const size = fitSize(image.frame.width, image.frame.height, width, height);
    image.setDepth(depth).setPosition(x, y).setDisplaySize(size.width, size.height);
  }
  building(b: Building): boolean {
    const name = b.type === 'house' ? houseVariantFallback(b.houseVariant, this.validHouseVariants) : undefined;
    const asset = b.type === 'house' ? (name ? houseAssetId(name) : undefined) : buildingAsset(b, this.exists);
    if (!asset) { this.remove(this.buildingImages, b.id); return false; }
    const d = C.buildings[b.type];
    this.image(this.buildingImages, b.id, asset, (b.x + d.width / 2) * C.tile, (b.y + d.height / 2) * C.tile, d.width * C.tile, d.height * C.tile, 2);
    this.buildingImages.get(b.id)!.setTint(b.type==='drill'&&b.ore==='gold'?0xffd477:0xffffff);
    if(b.arm)this.buildingImages.get(b.id)!.setRotation(b.arm.direction*Math.PI/2);
    return true;
  }
  beginWorkersFrame(): void { this.characters.beginFrame(); this.robots.beginFrame(); }
  rebaseWorkers(): void { this.characters.rebase(); this.robots.rebase(); }
  worker(v: Villager, position: Point, elapsed: number = C.step, targetX?: number, targetY?: number): boolean {
    const animated = v.kind === 'robot' ? this.robots.worker(v, position, elapsed) : this.characters.worker(v, position, elapsed, targetX, targetY);
    if (animated) {
      const old = this.workerImages.get(v.id);
      if (old && old !== animated) old.destroy();
      this.workerImages.set(v.id, animated);
      return true;
    }
    const old = this.workerImages.get(v.id);
    if (old instanceof Phaser.GameObjects.Sprite) old.anims.stop();
    const asset = workerAsset(v, this.exists);
    if (!asset) { this.remove(this.workerImages, v.id); return false; }
    this.image(this.workerImages, v.id, asset, (position.x + 0.5) * C.tile, (position.y + 0.5) * C.tile, C.tile, C.tile, 4);
    this.workerImages.get(v.id)!.setOrigin(0.5, 1);
    return true;
  }
  workerContains(id: number, point: Point): boolean | undefined { return this.robots.contains(id, point) ?? this.workerImages.get(id)?.getBounds().contains(point.x, point.y); }
  cargo(v: Villager, position: Point): boolean {
    const asset = v.cargoType === 'gold' ? 'goldCargo' : v.cargoType === 'iron' ? 'ironCargo' : 'wheatCargo';
    const anchor = this.robots.cargoAnchor(v.id) ?? this.characters.cargoAnchor(v.id);
    if (!v.cargo || !this.exists(asset)) {
      this.remove(this.cargoImages, v.id);
      if (v.cargo && anchor) { if (!this.robots.cargoFallback(v, position)) this.characters.cargoFallback(v, position); return true; }
      return false;
    }
    if (anchor) {
      this.image(this.cargoImages, v.id, asset, (position.x+.5)*C.tile+anchor.x, (position.y+.5)*C.tile+anchor.y, 12, 12, anchor.depth);
      return true;
    }
    this.image(this.cargoImages, v.id, asset, (position.x + 0.5) * C.tile + 7, (position.y + 0.5) * C.tile - (this.workerImages.has(v.id) ? 24 : 6), 12, 12, 6);
    return true;
  }
  conveyor(id:number,x:number,y:number,direction:Direction,inputs:readonly Direction[]):boolean { return this.conveyors.belt(id,x,y,direction,inputs); }
  logistic(layer:'belt'|'arm'|'item',id:number,asset:AssetId,x:number,y:number,width:number,height:number,rotation=0,originY=.5,flip=false):boolean {
    const map=this.logisticsImages[layer];
    if(!this.exists(asset)){this.remove(map,id);return false;}
    this.image(map,id,asset,x,y,width,height,layer==='belt'?1.6:layer==='arm'?6.2:6.6);
    const image=map.get(id)!;image.setOrigin(.5,originY).setRotation(rotation).setFlipX(flip);
    const view=this.scene.cameras.main.worldView;image.setVisible(x>=view.x-64&&x<=view.right+64&&y>=view.y-64&&y<=view.bottom+64);
    return true;
  }
  syncLogistics(belts:ReadonlySet<number>,arms:ReadonlySet<number>,items:ReadonlySet<number>,elapsed=0):void {
    this.conveyors.sync(belts,elapsed);
    const view=this.scene.cameras.main.worldView;for(const image of this.logisticsImages.belt.values())image.setVisible(image.x>=view.x-64&&image.x<=view.right+64&&image.y>=view.y-64&&image.y<=view.bottom+64);
    for(const [map,ids] of [[this.logisticsImages.belt,belts],[this.logisticsImages.arm,arms],[this.logisticsImages.item,items]] as const)for(const id of map.keys())if(!ids.has(id))this.remove(map,id);
  }
  sync(sites: readonly Building[], workers: readonly Villager[]): void {
    const buildings = new Set(sites.map(b => b.id)), people = new Set(workers.map(v => v.id));
    for (const id of this.buildingImages.keys()) if (!buildings.has(id)) this.remove(this.buildingImages, id);
    this.characters.sync(people);
    this.robots.sync(people);
    for (const images of [this.workerImages, this.cargoImages]) for (const id of images.keys()) if (!people.has(id)) this.remove(images, id);
  }
  private remove(images: Map<number, WorkerImage>, id: number): void { images.get(id)?.destroy(); images.delete(id); }
  reset(): void {
    this.characters.reset();
    this.robots.reset();
    this.conveyors.reset();
    for (const images of [this.buildingImages, this.workerImages, this.cargoImages,...Object.values(this.logisticsImages)]) { for (const image of images.values()) image.destroy(); images.clear(); }
  }
  private destroy(): void { this.reset(); this.clearTerrain(); this.characters.destroy(); this.robots.destroy(); }
}
