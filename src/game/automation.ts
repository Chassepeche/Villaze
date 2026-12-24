import { CONFIG as C } from './config';
import type { Building, Point, State } from './model';
export type Resource = 'wheat' | 'iron' | 'gold';
export type Direction = 0 | 1 | 2 | 3;
export const DIRECTIONS: readonly Point[] = [{x:0,y:-1},{x:1,y:0},{x:0,y:1},{x:-1,y:0}];
export const DIRECTION_NAMES = ['Nord','Est','Sud','Ouest'] as const;
export const opposite = (d: Direction): Direction => ((d+2)%4) as Direction;
export const cellKey = (p: Point): number => p.y*C.mapSize+p.x;
export const inMap = (p: Point): boolean => Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<C.mapSize&&p.y<C.mapSize;
export const adjacent = (p: Point,d: Direction): Point => ({x:p.x+DIRECTIONS[d].x,y:p.y+DIRECTIONS[d].y});
export function directionBetween(a: Point,b: Point): Direction {
  return (b.x>a.x?1:b.x<a.x?3:b.y>a.y?2:0) as Direction;
}
export interface TransportItem { id: number; resource: Resource; progress: number; entry: Direction }
export interface Conveyor extends Point { demolishing?: boolean; id: number; direction: Direction; item: TransportItem|null; inputCursor: number }
export interface InserterState { direction: Direction; filter: Resource|'all'; phase: 'idle'|'loaded'|'returning'; progress: number; item: TransportItem|null; lastResource: Resource }
export function newArm(direction: Direction): InserterState { return {direction,filter:'all',phase:'idle',progress:0,item:null,lastResource:'iron'}; }
export function extendTrace(trace: readonly Point[], end: Point): Point[] {
  const result=trace.map(p=>({...p}));
  if(!result.length) return [{...end}];
  let current=result[result.length-1];
  while(current.x!==end.x||current.y!==end.y) {
    const dx=end.x-current.x,dy=end.y-current.y;
    const next=Math.abs(dx)>=Math.abs(dy)&&dx!==0?{x:current.x+Math.sign(dx),y:current.y}:{x:current.x,y:current.y+Math.sign(dy)};
    const index=result.findIndex(p=>p.x===next.x&&p.y===next.y);
    if(index>=0) result.length=index+1; else result.push(next);
    current=result[result.length-1];
  }
  return result;
}
export function itemPosition(belt: Conveyor): Point {
  const item=belt.item!; const input=DIRECTIONS[item.entry],out=DIRECTIONS[belt.direction],p=item.progress;
  return p<.5?{x:belt.x+.5+input.x*(.5-p),y:belt.y+.5+input.y*(.5-p)}:{x:belt.x+.5+out.x*(p-.5),y:belt.y+.5+out.y*(p-.5)};
}
export class ConveyorNetwork {
  readonly cells: (Conveyor|undefined)[] = new Array(C.mapSize*C.mapSize);
  private array: Conveyor[]|null=null;
  private count=-1;
  private dirty=true;
  private destinations=new Int32Array(C.mapSize*C.mapSize);
  private winners=new Int32Array(C.mapSize*C.mapSize);
  private status=new Int8Array(C.mapSize*C.mapSize);
  private marks=new Uint32Array(C.mapSize*C.mapSize);
  private path=new Int32Array(C.mapSize*C.mapSize);
  private moved: (TransportItem|null)[]=new Array(C.mapSize*C.mapSize).fill(null);
  private epoch=0;
  private forcedCycle=new Uint8Array(C.mapSize*C.mapSize);
  private cycleVisited=new Uint8Array(C.mapSize*C.mapSize);
  private nextEpoch():void {this.epoch=(this.epoch+1)>>>0;if(!this.epoch){this.marks.fill(0);this.epoch=1;}}
  invalidate(): void {this.dirty=true;}
  refresh(belts: Conveyor[]): void {
    if(!this.dirty&&this.array===belts&&this.count===belts.length)return;
    this.cells.fill(undefined);for(const belt of belts)this.cells[cellKey(belt)]=belt;
    this.array=belts;this.count=belts.length;this.dirty=false;
  }
  at(p:Point): Conveyor|undefined {return inMap(p)?this.cells[cellKey(p)]:undefined;}
  step(belts:Conveyor[],dt:number):void {
    this.refresh(belts); const {destinations:to,winners,status,marks,path,moved}=this;
    to.fill(-1);winners.fill(-1);status.fill(0);
    for(const belt of belts) {
      if(!belt.item)continue;
      belt.item.progress=Math.min(1,belt.item.progress+dt*C.conveyorSpeed);
      if(belt.item.progress+1e-8<1)continue;
      const target=this.at(adjacent(belt,belt.direction));if(!target||target.demolishing)continue;
      const source=cellKey(belt),dest=cellKey(target);to[source]=dest;
      const previous=winners[dest],cursor=target.inputCursor;
      const rank=(value:number)=>(value-cursor-1+this.cells.length)%this.cells.length;
      if(previous<0||rank(source)<rank(previous))winners[dest]=source;
    }
    this.cycleVisited.fill(0);this.forcedCycle.fill(0);
    // A filled cycle cannot accept an external item, but its internal rotation remains feasible.
    for(const belt of belts){
      let current=cellKey(belt);if(this.cycleVisited[current]||!belt.item||to[current]<0)continue;
      this.nextEpoch();let length=0;
      while(!this.cycleVisited[current]&&this.cells[current]?.item&&to[current]>=0){
        if(marks[current]===this.epoch){let first=0;while(path[first]!==current)first++;for(let i=first;i<length;i++){winners[to[path[i]]]=path[i];this.forcedCycle[to[path[i]]]=1;}break;}
        marks[current]=this.epoch;path[length++]=current;current=to[current];
      }
      for(let i=0;i<length;i++)this.cycleVisited[path[i]]=1;
    }
    for(const belt of belts) {
      let current=cellKey(belt);if(to[current]<0||status[current])continue;
      this.nextEpoch();let length=0,canMove=false;
      while(true) {
        if(status[current]){canMove=status[current]===1;break;}
        if(marks[current]===this.epoch){canMove=true;break;}
        const dest=to[current];
        if(dest<0||winners[dest]!==current){canMove=false;break;}
        marks[current]=this.epoch;path[length++]=current;
        if(!this.cells[dest]!.item){canMove=true;break;}
        current=dest;
      }
      for(let i=0;i<length;i++)status[path[i]]=canMove?1:-1;
    }
    for(const belt of belts) {const source=cellKey(belt);if(status[source]===1){moved[source]=belt.item;belt.item=null;}}
    for(const belt of belts) {
      const source=cellKey(belt),item=moved[source];if(!item)continue;
      const target=this.cells[to[source]]!;
      item.progress=0;item.entry=opposite(belt.direction);target.item=item;if(!this.forcedCycle[to[source]])target.inputCursor=source;moved[source]=null;
    }
  }
}
export interface AutomationPorts {
  takeAt(p:Point,filter:Resource|'all',last:Resource):TransportItem|null;
  putAt(p:Point,item:TransportItem):boolean;
}
export function stepInserters(buildings: readonly Building[],ports:AutomationPorts,dt:number):void {
  // Stable priority makes simultaneous access deterministic; each take removes its unit atomically.
  for(const building of buildings.filter(b=>b.type==='inserter').sort((a,b)=>a.id-b.id)) {
    const arm=building.arm!;
    if(arm.phase==='idle') {
      if(building.demolishing)continue;
      const item=ports.takeAt(adjacent(building,opposite(arm.direction)),arm.filter,arm.lastResource);
      if(!item)continue;
      arm.item=item;arm.lastResource=item.resource;arm.phase='loaded';arm.progress=0;
    }
    if(arm.phase==='loaded') {
      arm.progress=Math.min(.5,arm.progress+dt/C.inserterSeconds);
      if(arm.progress+1e-8>=.5&&ports.putAt(adjacent(building,arm.direction),arm.item!)) {arm.item=null;arm.phase='returning';}
    } else if(arm.phase==='returning') {
      arm.progress=Math.min(1,arm.progress+dt/C.inserterSeconds);
      if(arm.progress+1e-8>=1){arm.progress=0;arm.phase='idle';}
    }
  }
}
