import { dominantDirection, WALK_DIRECTIONS, type WalkDirection } from './character-animation';
import type { Point } from './model';
export interface RobotProfile {
  version: 1; id: 'robot'; motion: 'hover'; frameSize: number; displaySize: number;
  idle: {file: 'idle.png'; orientations: WalkDirection[]};
  anchor: Point;
  hover: {height:number; amplitude:number; periodSeconds:number};
  shadow: {width:number; height:number; alpha:number};
}
export function isRobotProfile(value: unknown): value is RobotProfile {
  const p=value as RobotProfile, positive=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>0;
  return !!p&&p.version===1&&p.id==='robot'&&p.motion==='hover'&&Number.isInteger(p.frameSize)&&p.frameSize>0&&p.frameSize<=128
    &&positive(p.displaySize)&&p.displaySize<=64&&p.idle?.file==='idle.png'&&Array.isArray(p.idle.orientations)
    &&p.idle.orientations.length===WALK_DIRECTIONS.length&&WALK_DIRECTIONS.every(d=>p.idle.orientations.includes(d))
    &&positive(p.anchor?.x)&&p.anchor.x<=p.frameSize&&positive(p.anchor?.y)&&p.anchor.y<=p.frameSize
    &&positive(p.hover?.height)&&positive(p.hover.amplitude)&&p.hover.amplitude<p.hover.height&&positive(p.hover.periodSeconds)
    &&positive(p.shadow?.width)&&positive(p.shadow.height)&&positive(p.shadow.alpha)&&p.shadow.alpha<=1;
}
/** Rendering state only. It never writes to a villager, a route, or a save. */
export class RobotMotion {
  private initialized=false;
  private x=0; private y=0;
  private phase:number;
  facing:WalkDirection='south';
  moving=false;
  get offsetY():number {return -this.profile.hover.height+Math.sin(this.phase*Math.PI*2)*this.profile.hover.amplitude;}
  constructor(id:number,private profile:RobotProfile){this.phase=(Math.imul(id,0x9e3779b1)>>>0)/0x100000000;}
  rebase():void {this.initialized=false;}
  update(x:number,y:number,elapsed:number):this {
    const dx=x-this.x,dy=y-this.y,distance=Math.hypot(dx,dy),initialized=this.initialized;
    this.x=x;this.y=y;this.initialized=true;
    if(elapsed<=0||!Number.isFinite(elapsed))return this;
    this.moving=initialized&&distance>.01&&distance<=64;
    if(this.moving)this.facing=dominantDirection(dx,dy,this.facing);
    this.phase=(this.phase+elapsed/this.profile.hover.periodSeconds)%1;
    return this;
  }
}
/** Fixed ground-relative hit area, including both the body and the old ground click point.
 * It covers the full hover envelope but never changes with phase or orientation. */
export function robotHitBounds(ground:Point,p:RobotProfile){
  const scale=p.displaySize/p.frameSize,left=-p.anchor.x*scale;
  const top=-p.anchor.y*scale-p.hover.height-p.hover.amplitude;
  const bottom=Math.max(8,(p.frameSize-p.anchor.y)*scale-p.hover.height+p.hover.amplitude);
  return {x:ground.x+left,y:ground.y+top,width:p.displaySize,height:bottom-top};
}
