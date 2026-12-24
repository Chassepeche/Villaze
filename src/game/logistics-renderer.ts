import Phaser from 'phaser';
import { CONFIG as C } from './config';
import { adjacent, cellKey, DIRECTIONS, itemPosition, opposite, type Direction } from './automation';
import type { Point, Simulation } from './model';
import type { AssetRenderer } from './asset-renderer';
import type { AssetId } from './asset-catalog';
export class LogisticsRenderer {
  private chunks=new Map<number,Phaser.GameObjects.Graphics>();
  private moving:Phaser.GameObjects.Graphics;
  private revision=-1;
  private state:Simulation['state']|null=null;
  private previous=new Map<number,Point>();
  private armsPrevious=new Map<number,number>();
  constructor(private scene:Phaser.Scene,private simulation:Simulation,private assets:AssetRenderer){this.moving=scene.add.graphics().setDepth(6.5);}
  private armPoint(b:Simulation['state']['buildings'][number],progress:number):Point {
    const angle=Math.atan2(DIRECTIONS[b.arm!.direction].y,DIRECTIONS[b.arm!.direction].x)+Math.PI+2*Math.PI*progress;
    return {x:b.x+.5+Math.cos(angle),y:b.y+.5+Math.sin(angle)};
  }
  capture():void {
    this.previous.clear();this.armsPrevious.clear();
    for(const belt of this.simulation.state.conveyors)if(belt.item)this.previous.set(belt.item.id,itemPosition(belt));
    for(const b of this.simulation.state.buildings)if(b.arm){this.armsPrevious.set(b.id,b.arm.progress);if(b.arm.item)this.previous.set(b.arm.item.id,this.armPoint(b,b.arm.progress));}
  }
  reset():void {this.previous.clear();this.armsPrevious.clear();this.revision=-1;this.state=null;}
  draw(alpha:number,selected:number|null):void {
    const s=this.simulation.state,view=this.scene.cameras.main.worldView;
    if(this.state!==s||this.revision!==this.simulation.topologyRevision){
      this.state=s;this.revision=this.simulation.topologyRevision;
      for(const chunk of this.chunks.values())chunk.destroy();this.chunks.clear();
      this.simulation.network.refresh(s.conveyors);
      for(const belt of s.conveyors){
        const key=Math.floor(belt.y/16)*7+Math.floor(belt.x/16);let g=this.chunks.get(key);
        if(!g){g=this.scene.add.graphics().setDepth(1.8);this.chunks.set(key,g);}
        const x=belt.x*C.tile,y=belt.y*C.tile,inputs:Direction[]=[];
        for(let d=0;d<4;d++){const other=this.simulation.beltAt(adjacent(belt,d as Direction));if(other&&other.direction===opposite(d as Direction))inputs.push(d as Direction);}
        const corner=inputs.length===1&&inputs[0]!==opposite(belt.direction);
        const asset:AssetId=inputs.length>1?'conveyorMerge':corner?'conveyorCorner':'conveyorStraight';
        const sprite=this.assets.logistic('belt',belt.id,asset,x+16,y+16,32,32,belt.direction*Math.PI/2, .5,corner&&((inputs[0]-belt.direction+4)%4===1));
        if(!sprite)g.fillStyle(0x887f62).fillRect(x+3,y+3,26,26);
        const out=DIRECTIONS[belt.direction],side={x:-out.y,y:out.x};
        g.lineStyle(2,0x263e35).lineBetween(x+16-out.x*7,y+16-out.y*7,x+16+out.x*8,y+16+out.y*8);
        g.fillStyle(0x263e35).fillTriangle(x+16+out.x*11,y+16+out.y*11,x+16+out.x*4+side.x*4,y+16+out.y*4+side.y*4,x+16+out.x*4-side.x*4,y+16+out.y*4-side.y*4);
      }
    }
    for(const [key,g] of this.chunks){const x=(key%7)*512,y=Math.floor(key/7)*512;g.setVisible(view.right>=x&&view.bottom>=y&&view.x<=x+512&&view.y<=y+512);}
    const g=this.moving;g.clear();const itemIds=new Set<number>(),armIds=new Set<number>();
    const lerp=(id:number,p:Point)=>{const before=this.previous.get(id)??p;return {x:(before.x+(p.x-before.x)*alpha)*C.tile,y:(before.y+(p.y-before.y)*alpha)*C.tile};};
    const item=(id:number,resource:'wheat'|'iron'|'gold',position:Point)=>{
      itemIds.add(id);const p=lerp(id,position),visible=p.x>=view.x-32&&p.x<=view.right+32&&p.y>=view.y-32&&p.y<=view.bottom+32;
      if(this.assets.logistic('item',id,resource,p.x,p.y,10,10))return;
      if(visible){g.fillStyle(resource==='gold'?0xffcf48:resource==='wheat'?0xe9c344:0x9c6f9e).fillRect(p.x-4,p.y-4,8,8);g.lineStyle(1,0x263e35).strokeRect(p.x-4,p.y-4,8,8);}
    };
    for(const belt of s.conveyors){if(belt.item)item(belt.item.id,belt.item.resource,itemPosition(belt));if(belt.id===selected)g.lineStyle(3,0xe7a329).strokeRect(belt.x*32+2,belt.y*32+2,28,28);}
    for(const b of s.buildings)if(b.arm){
      armIds.add(b.id);const arm=b.arm,previous=this.armsPrevious.get(b.id)??arm.progress;
      let progress=arm.progress;if(previous>progress&&arm.phase==='idle')progress=1;
      const p=previous+(progress-previous)*alpha,tip=this.armPoint(b,p),x=(b.x+.5)*32,y=(b.y+.5)*32;
      const angle=Math.atan2(tip.y-b.y-.5,tip.x-b.x-.5)+Math.PI/2;
      const sprite=this.assets.logistic('arm',b.id,'inserterArm',x,y,16,32,angle,1);
      if(!sprite){g.lineStyle(4,0xb49650).lineBetween(x,y,tip.x*32,tip.y*32);g.fillStyle(0x3e463d).fillCircle(x,y,4);}
      if(b.arm.item)item(b.arm.item.id,b.arm.item.resource,this.armPoint(b,arm.progress));
      if(b.id===selected){const input=adjacent(b,opposite(arm.direction)),out=adjacent(b,arm.direction);g.lineStyle(2,0x448749).strokeRect(input.x*32+5,input.y*32+5,22,22);g.lineStyle(2,0x426e9b).strokeRect(out.x*32+5,out.y*32+5,22,22);}
    }
    this.assets.syncLogistics(new Set(s.conveyors.map(b=>b.id)),armIds,itemIds);
  }
}
