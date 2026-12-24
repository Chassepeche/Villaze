import {Simulation,initialState} from './model';
import type {Direction} from './automation';
export function benchmarkVillage():Simulation {
 const s=new Simulation(initialState(42));s.state.gold=100000;s.state.iron=100000;s.state.wheat=10000;
 s.state.deposits=s.state.deposits.slice(0,5); // Fixed historical benchmark layout.
 [[24,23],[8,8],[60,8],[80,8],[90,30]].forEach(([x,y],i)=>{s.state.deposits[i].x=x;s.state.deposits[i].y=y;});s.invalidateWorld();
 const build=(type:Parameters<Simulation['build']>[0],x:number,y:number,d:Direction=0)=>{const error=s.build(type,x,y,d);if(error)throw new Error(`${type} ${x},${y}: ${error}`);return s.state.buildings.at(-1)!;};
 const line=(p:number[][])=>{const error=s.buildConveyors(p.map(([x,y])=>({x,y})));if(error)throw new Error(error);};
 for(let i=0;i<25;i++)build('house',2+3*(i%10),3+3*Math.floor(i/10));
 const farms=[];for(const y of [26,32])for(let i=0;i<6;i++){build('field',10+4*i,y);farms.push(build('harvester',10+4*i,y));}
 const stores=[];for(let i=0;i<6;i++){const w=build('warehouse',10+4*i,39);w.inventory={wheat:35,iron:5};w.minimumFood=20;stores.push(w);}
 for(let i=0;i<6;i++){
  const x=11+4*i;build('inserter',x,34,2);line([[x,35],[x,36],[x,37]]);build('inserter',x,38,2);
  build('inserter',x,28,2);const path=[[x,29],[x+1,29],[x+2,29]];for(let y=30;y<=39;y++)path.push([x+2,y]);line(path);build('inserter',x+1,39,3);
 }
 const drills=s.state.deposits.map(d=>build('drill',d.x,d.y));
 build('inserter',23,23,3);line([[22,23],[21,23],[20,23],[20,22]]);build('inserter',20,21,0);
 for(let i=0;i<37;i++){const x=45+6*(i%8),y=70+4*Math.floor(i/8);const a=build('warehouse',x,y),b=build('warehouse',x+3,y);a.inventory={wheat:20,iron:20};b.inventory={wheat:20,iron:20};build('inserter',x+2,y,1);build('inserter',x+2,y+1,3);}
 for(let i=0;i<10;i++){
  const y=45+2*i,p:number[][]=[];for(let x=45;x<=94;x++)p.push([x,y]);for(let x=94;x>=46;x--)p.push([x,y+1]);line(p);line([[45,y+1],[45,y]]);
 }
 for(const b of s.state.conveyors.filter(b=>b.y>=45&&b.y<65))b.item={id:s.state.nextId++,resource:b.id%2?'wheat':'iron',entry:((b.direction+2)%4) as Direction,progress:0};
 for(let i=0;i<99;i++){const error=s.spawn();if(error)throw new Error(error);}
 for(const [i,m] of farms.entries()){s.setDestination(m.id,stores[i%6].id);s.assign(m.id);s.assign(m.id);}
 for(const d of drills){s.assign(d.id);s.assign(d.id);}
 for(const w of stores)for(let i=0;i<4;i++)s.assign(w.id);
 return s;
}
