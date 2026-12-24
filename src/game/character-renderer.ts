import Phaser from 'phaser';
import { CHARACTER_PROFILES, characterTextureKey } from './character-catalog';
import { CharacterMotion, CARGO_ANCHORS, WALK_DIRECTIONS, type CharacterProfile, type WalkDirection } from './character-animation';
import type { Point, Villager } from './model';
import { CONFIG as C } from './config';
interface CharacterView {
  sprite: Phaser.GameObjects.Sprite; motion: CharacterMotion; profile: CharacterProfile;
  key: string; frame: number;
}
export class CharacterRenderer {
  private profiles = new Map<string, CharacterProfile>();
  private walks = new Map<string, ReadonlySet<WalkDirection>>();
  private views = new Map<number, CharacterView>();
  private cargoBack?: Phaser.GameObjects.Graphics;
  private cargoFront?: Phaser.GameObjects.Graphics;
  constructor(private scene: Phaser.Scene) {}
  preload(files: ReadonlySet<string>): void {
    for (const profile of CHARACTER_PROFILES) {
      for (const file of [profile.idle.file, ...WALK_DIRECTIONS.map(d => profile.walk[d].file)]) {
        const path = `/assets/characters/${profile.id}/${file}`;
        if (files.has(path)) this.scene.load.spritesheet(characterTextureKey(profile.id, file), path, { frameWidth: 32, frameHeight: 32 });
      }
    }
  }
  private valid(profile: CharacterProfile, file: string, frames: number): boolean {
    const key = characterTextureKey(profile.id, file);
    if (!this.scene.textures.exists(key)) return false;
    const texture = this.scene.textures.get(key), source = texture.source[0];
    if (source.width !== frames * 32 || source.height !== 32) return false;
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return true;
  }
  prepare(): void {
    for (const p of CHARACTER_PROFILES) {
      if (!this.valid(p, p.idle.file, 8)) continue;
      this.profiles.set(p.id, p);
      const available = new Set<WalkDirection>(); this.walks.set(p.id, available);
      for (const dir of WALK_DIRECTIONS) {
        const clip = p.walk[dir], key = characterTextureKey(p.id, clip.file);
        if (!this.valid(p, clip.file, clip.frames)) continue;
        available.add(dir);
        if (!this.scene.anims.exists(key)) {
          const baseMs = Math.min(...clip.durationsMs);
          this.scene.anims.create({ key, repeat: -1, frameRate: 1000 / baseMs,
            frames: clip.durationsMs.map((ms, frame) => ({ key, frame, duration: ms - baseMs })) });
        }
      }
    }
    if (this.profiles.size) {
      this.cargoBack = this.scene.add.graphics().setDepth(3.8);
      this.cargoFront = this.scene.add.graphics().setDepth(6);
    }
  }
  beginFrame(): void { this.cargoBack?.clear(); this.cargoFront?.clear(); }
  worker(v: Villager, position: Point, elapsed: number, targetX?: number, targetY?: number): Phaser.GameObjects.Sprite | undefined {
    const p = this.profiles.get(v.kind);
    if (!p) { this.views.delete(v.id); return undefined; }
    let view = this.views.get(v.id);
    if (!view) {
      const key = characterTextureKey(p.id, p.idle.file);
      const sprite = this.scene.add.sprite(0, 0, key, 0).setDepth(4);
      view = { sprite, motion: new CharacterMotion(v.id, p), profile: p, key: '', frame: -1 }; this.views.set(v.id, view);
    }
    const x = (position.x + .5) * C.tile, y = (position.y + .5) * C.tile;
    const motion = view.motion.update(x, y, elapsed, targetX, targetY);
    const walking = motion.moving && this.walks.get(p.id)!.has(motion.direction);
    const clip = p.walk[motion.direction];
    const frame = walking ? motion.frame : p.idle.orientations.indexOf(motion.facing);
    const feet = walking ? clip.feet : p.idle.feet[frame];
    const key = characterTextureKey(p.id, walking ? clip.file : p.idle.file);
    if (view.key !== key) {
      if (walking) {
        // Shared Phaser animation, entered only on a direction/mode change.
        // Its clock is paused: distance controls the frame, including at variable simulation speeds.
        view.sprite.anims.play(key); view.sprite.anims.pause();
      } else { view.sprite.anims.stop(); view.sprite.setTexture(key, frame); }
      view.key = key; view.frame = -1;
    }
    if (view.frame !== frame) {
      if (walking) view.sprite.anims.setCurrentFrame(this.scene.anims.get(key).frames[frame]);
      else view.sprite.setFrame(frame);
      view.frame = frame;
    }
    view.sprite.setOrigin(.5, feet / 32).setPosition(x, y);
    return view.sprite;
  }
  cargoAnchor(id: number) { const view = this.views.get(id); return view ? CARGO_ANCHORS[view.motion.facing] : undefined; }
  cargoFallback(v: Villager, position: Point): void {
    const anchor = this.cargoAnchor(v.id); if (!anchor) return;
    const graphics = anchor.depth < 4 ? this.cargoBack : this.cargoFront;
    graphics?.fillStyle(v.cargoType === 'gold' ? 0xffcf48 : v.cargoType === 'iron' ? 0x9c6f9e : 0xe9c344)
      .fillRect((position.x+.5)*C.tile+anchor.x-3, (position.y+.5)*C.tile+anchor.y-3, 6, 6);
  }
  rebase(): void { for (const view of this.views.values()) view.motion.rebase(); }
  sync(ids: ReadonlySet<number>): void { for (const id of this.views.keys()) if (!ids.has(id)) this.views.delete(id); }
  reset(): void { this.views.clear(); this.beginFrame(); }
  destroy(): void { this.reset(); this.cargoBack?.destroy(); this.cargoFront?.destroy(); }
}
