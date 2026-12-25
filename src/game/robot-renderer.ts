import Phaser from 'phaser';
import { CONFIG as C } from './config';
import { characterTextureKey } from './character-catalog';
import { isRobotProfile, RobotMotion, robotHitBounds } from './robot-animation';
import type { Point, Villager } from './model';
import type { WalkDirection } from './character-animation';
const manifests=import.meta.glob('/public/assets/characters/robot/animations.json',{eager:true,query:'?raw',import:'default'});
const profile=Object.values(manifests).map(raw=>{try{return JSON.parse(raw as string) as unknown;}catch{return undefined;}}).find(isRobotProfile);
const key=characterTextureKey('robot','idle.png');
const CARGO:Record<WalkDirection,{x:number;y:number;depth:number}>={
  south:{x:9,y:-12,depth:6},east:{x:9,y:-12,depth:6},west:{x:-9,y:-12,depth:6},north:{x:9,y:-15,depth:3.8},
};
interface View {sprite:Phaser.GameObjects.Image;motion:RobotMotion;ground:Point}
/** AssetRenderer owns image destruction; this renderer owns the visual state and shared graphics. */
export class RobotRenderer {
  private ready=false;
  private views=new Map<number,View>();
  private shadow?:Phaser.GameObjects.Graphics;
  private cargoBack?:Phaser.GameObjects.Graphics;
  private cargoFront?:Phaser.GameObjects.Graphics;
  constructor(private scene:Phaser.Scene){}
  preload(files:ReadonlySet<string>):void {
    if(profile&&files.has(`/assets/characters/robot/${profile.idle.file}`))this.scene.load.spritesheet(key,`/assets/characters/robot/${profile.idle.file}`,{frameWidth:profile.frameSize,frameHeight:profile.frameSize});
  }
  prepare():void {
    if(!profile||!this.scene.textures.exists(key))return;
    const texture=this.scene.textures.get(key),source=texture.source[0];
    if(source.width!==profile.frameSize*profile.idle.orientations.length||source.height!==profile.frameSize)return;
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);this.ready=true;
    this.shadow=this.scene.add.graphics().setDepth(1.7);
    this.cargoBack=this.scene.add.graphics().setDepth(3.8);
    this.cargoFront=this.scene.add.graphics().setDepth(6);
  }
  beginFrame():void {this.shadow?.clear();this.cargoBack?.clear();this.cargoFront?.clear();}
  worker(v:Villager,position:Point,elapsed:number):Phaser.GameObjects.Image|undefined {
    if(!this.ready||!profile||v.kind!=='robot')return;
    let view=this.views.get(v.id);
    if(!view){
      const sprite=this.scene.add.image(0,0,key,profile.idle.orientations.indexOf('south')).setDepth(4)
        .setOrigin(profile.anchor.x/profile.frameSize,profile.anchor.y/profile.frameSize).setDisplaySize(profile.displaySize,profile.displaySize);
      view={sprite,motion:new RobotMotion(v.id,profile),ground:{x:0,y:0}};this.views.set(v.id,view);
    }
    const x=(position.x+.5)*C.tile,y=(position.y+.5)*C.tile;
    view.ground.x=x;view.ground.y=y;
    const motion=view.motion.update(x,y,elapsed),frame=profile.idle.orientations.indexOf(motion.facing);
    if(Number(view.sprite.frame.name)!==frame)view.sprite.setFrame(frame);
    view.sprite.setPosition(x,y+motion.offsetY);
    this.shadow?.fillStyle(0x000000,profile.shadow.alpha).fillEllipse(x,y+1,profile.shadow.width,profile.shadow.height);
    return view.sprite;
  }
  contains(id:number,point:Point):boolean|undefined {
    const view=this.views.get(id);if(!view||!profile)return;
    const b=robotHitBounds(view.ground,profile);
    return point.x>=b.x&&point.x<=b.x+b.width&&point.y>=b.y&&point.y<=b.y+b.height;
  }
  cargoAnchor(id:number){
    const view=this.views.get(id);if(!view)return;
    const anchor=CARGO[view.motion.facing];return {...anchor,y:anchor.y+view.motion.offsetY};
  }
  cargoFallback(v:Villager,position:Point):boolean {
    const anchor=this.cargoAnchor(v.id);if(!anchor)return false;
    const g=anchor.depth<4?this.cargoBack:this.cargoFront;
    g?.fillStyle(v.cargoType==='gold'?0xffcf48:v.cargoType==='iron'?0x9c6f9e:0xe9c344)
      .fillRect((position.x+.5)*C.tile+anchor.x-3,(position.y+.5)*C.tile+anchor.y-3,6,6);
    return true;
  }
  rebase():void {for(const view of this.views.values())view.motion.rebase();}
  sync(ids:ReadonlySet<number>):void {for(const id of this.views.keys())if(!ids.has(id))this.views.delete(id);}
  reset():void {this.views.clear();this.beginFrame();}
  destroy():void {this.reset();this.shadow?.destroy();this.cargoBack?.destroy();this.cargoFront?.destroy();}
}
