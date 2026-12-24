import { CONFIG as C } from './config';
import type { Building, Point, Villager } from './model';
export interface FoodState {
  mealClock:number; hungryFor:number|null; targetId:number|null; path:Point[]; retry:number;
}
export const newFood = ():FoodState => ({mealClock:0,hungryFor:null,targetId:null,path:[],retry:0});
export class FoodReservations {
  private counts=new Map<number,number>();
  rebuild(workers: readonly Villager[]):void {this.counts.clear();for(const v of workers)if(v.food?.targetId!==null&&v.food?.targetId!==undefined)this.add(v.food.targetId);}
  count(id:number):number{return this.counts.get(id)??0;}
  add(id:number):void {this.counts.set(id,this.count(id)+1);}
  release(id:number):void {const n=this.count(id)-1;if(n>0)this.counts.set(id,n);else this.counts.delete(id);}
}
export function exportedWheat(stock:number,minimum:number,reserved:number):number {return Math.max(0,stock-Math.max(minimum,reserved));}
export function moveWorker(v:Point,path:Point[],dt:number):void {
  let distance=C.walkSpeed*dt;
  while(distance>0&&path.length){const p=path[0],length=Math.hypot(p.x-v.x,p.y-v.y);
    if(length<=distance){v.x=p.x;v.y=p.y;path.shift();distance-=length;}
    else{v.x+=(p.x-v.x)/length*distance;v.y+=(p.y-v.y)/length*distance;distance=0;}}
}
export function joinRoute(v:Point,route:Point[]):Point[] {
  if(!Number.isInteger(v.x)||!Number.isInteger(v.y))route.unshift({x:Math.round(v.x),y:Math.round(v.y)});
  return route;
}
export function isFoodStore(b:Building):boolean{return b.type==='hall'||b.type==='warehouse';}
