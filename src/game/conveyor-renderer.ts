import Phaser from 'phaser';
import { CONFIG as C } from './config';
import { conveyorAppearance } from './conveyor-appearance';
import { frameAtPhase } from './character-animation';
import type { Direction } from './automation';
const manifests = import.meta.glob('/public/assets/logistics/conveyors/animations.json', { eager: true, query: '?raw', import: 'default' });
const profile = JSON.parse(Object.values(manifests)[0] as string) as {frameSize:number;clips:Record<'straight'|'corner',{file:string;frames:number;durationsMs:number[]}>};
type Clip = keyof typeof profile.clips;
const key = (clip: Clip) => `villaze:conveyor:${clip}`;
interface View { sprite: Phaser.GameObjects.Sprite; clip: Clip; reverse: boolean }
/** One visual clock, two shared textures/animations. No per-belt playback or timers. */
export class ConveyorRenderer {
  private views = new Map<number, View>();
  private elapsedMs = 0;
  private reverseDurations = Object.fromEntries(Object.entries(profile.clips).map(([clip, data]) => [clip, [...data.durationsMs].reverse()])) as Record<Clip, number[]>;
  private cycleMs = profile.clips.straight.durationsMs.reduce((a,b)=>a+b,0);
  constructor(private scene: Phaser.Scene) {}
  preload(): void {
    for (const clip of Object.keys(profile.clips) as Clip[]) this.scene.load.spritesheet(key(clip), `/assets/logistics/conveyors/${profile.clips[clip].file}`, { frameWidth: profile.frameSize, frameHeight: profile.frameSize });
  }
  prepare(): void {
    for (const clip of Object.keys(profile.clips) as Clip[]) {
      if (!this.scene.textures.exists(key(clip))) continue;
      this.scene.textures.get(key(clip)).setFilter(Phaser.Textures.FilterMode.NEAREST);
      if (!this.scene.anims.exists(key(clip))) {
        const durations = profile.clips[clip].durationsMs, base = Math.min(...durations);
        this.scene.anims.create({key:key(clip),repeat:-1,frameRate:1000/base,
          frames:durations.map((ms,frame)=>({key:key(clip),frame,duration:ms-base}))});
      }
    }
  }
  belt(id: number, x: number, y: number, output: Direction, inputs: readonly Direction[]): boolean {
    const appearance = conveyorAppearance(output, inputs), clip = appearance.clip;
    if (!this.scene.anims.exists(key(clip))) return false;
    let view = this.views.get(id);
    if (!view) {
      view = {sprite:this.scene.add.sprite(x,y,key(clip),0).setDepth(1.6),clip,reverse:appearance.reverse};
      this.views.set(id,view);
      view.sprite.anims.play(key(clip)); view.sprite.anims.pause();
    } else if (view.clip !== clip) {
      view.sprite.anims.play(key(clip)); view.sprite.anims.pause();
    }
    view.clip=clip; view.reverse=appearance.reverse;
    view.sprite.setPosition(x,y).setDisplaySize(C.tile,C.tile).setRotation(appearance.rotation);
    return true;
  }
  sync(ids: ReadonlySet<number>, elapsed: number): void {
    this.elapsedMs = (this.elapsedMs + Math.max(0,elapsed)*1000) % this.cycleMs;
    const phase = this.elapsedMs/this.cycleMs, frames = {} as Record<Clip, {forward:number;reverse:number}>;
    for (const clip of Object.keys(profile.clips) as Clip[]) frames[clip] = {
      forward:frameAtPhase(phase,profile.clips[clip].durationsMs),
      reverse:profile.clips[clip].frames-1-frameAtPhase(phase,this.reverseDurations[clip]),
    };
    const camera=this.scene.cameras.main.worldView;
    for (const [id,view] of this.views) {
      if (!ids.has(id)) {view.sprite.destroy();this.views.delete(id);continue;}
      const {sprite,clip,reverse}=view;
      const frame=reverse?frames[clip].reverse:frames[clip].forward;
      sprite.setVisible(sprite.x>=camera.x-C.tile&&sprite.x<=camera.right+C.tile&&sprite.y>=camera.y-C.tile&&sprite.y<=camera.bottom+C.tile);
      if (Number(sprite.frame.name)!==frame) sprite.anims.setCurrentFrame(this.scene.anims.get(key(clip)).frames[frame]);
    }
  }
  reset(): void {for (const view of this.views.values()) view.sprite.destroy();this.views.clear();}
}
