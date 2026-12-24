import Phaser from 'phaser';
import {CONFIG as C} from './config';
import {DIRECTIONS} from './automation';
import type {Building} from './model';
import type {FlowInspection} from './inspection';
export class InteractionRenderer {
 private flow:Phaser.GameObjects.Graphics;
 private marker:Phaser.GameObjects.Graphics;
 constructor(private scene:Phaser.Scene){this.flow=scene.add.graphics().setDepth(6.8);this.marker=scene.add.graphics().setDepth(8);}
 trace(result:FlowInspection|null):void {
  const g=this.flow;g.clear();if(!result)return;
  g.lineStyle(2,0xe7a329,.75);
  for(const p of result.cells){const d=DIRECTIONS[p.direction],x=(p.x+.5)*C.tile,y=(p.y+.5)*C.tile;g.lineBetween(x-d.x*4-d.y*3,y-d.y*4+d.x*3,x+d.x*3,y+d.y*3);g.lineBetween(x-d.x*4+d.y*3,y-d.y*4-d.x*3,x+d.x*3,y+d.y*3);}
  if(result.obstacle)g.lineStyle(2,0xc34638,.9).strokeRect(result.obstacle.x*C.tile+1,result.obstacle.y*C.tile+1,C.tile-2,C.tile-2);
 }
 destination(b:Building|undefined):void {
  const g=this.marker;g.clear();if(!b)return;
  const c=this.scene.cameras.main,v=c.worldView,d=C.buildings[b.type],tx=(b.x+d.width/2)*C.tile,ty=(b.y+d.height/2)*C.tile;
  if(v.contains(tx,ty))return;
  const cx=v.centerX,cy=v.centerY,dx=tx-cx,dy=ty-cy;
  const scale=Math.min((v.width/2-18/c.zoom)/Math.abs(dx||.0001),(v.height/2-18/c.zoom)/Math.abs(dy||.0001));
  const x=cx+dx*scale,y=cy+dy*scale,length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length,size=8/c.zoom;
  g.fillStyle(0xe7a329,.9).fillTriangle(x+ux*size,y+uy*size,x-ux*size-uy*size*.6,y-uy*size+ux*size*.6,x-ux*size+uy*size*.6,y-uy*size-ux*size*.6);
 }
}
