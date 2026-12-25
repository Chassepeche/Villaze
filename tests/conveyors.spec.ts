import {test,expect,type Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {initialState} from '../src/game/model';
import {DIRECTIONS,opposite,type Conveyor,type Direction} from '../src/game/automation';
const out='docs/conveyors';mkdirSync(out,{recursive:true});
function fixture(stress=false){
 const state=initialState(17);state.villagers=[];state.conveyors=[];state.autoBirth=false;
 const add=(x:number,y:number,direction:Direction)=>{const b:Conveyor={id:state.nextId++,x,y,direction,item:null,inputCursor:0};state.conveyors.push(b);return b;};
 if(stress){for(let y=30;y<50;y++)for(let x=30;x<60;x++)add(x,y,1);}
 else {
  for(let output=0;output<4;output++)for(let variant=0;variant<3;variant++){
   const x=34+output*5,y=33+variant*5,entry=(output+(variant===0?2:variant===1?3:1))%4 as Direction;
   const b=add(x,y,output as Direction);const v=DIRECTIONS[entry];add(x+v.x,y+v.y,opposite(entry));
   const d=DIRECTIONS[output];add(x+d.x,y+d.y,output as Direction);
   b.item={id:state.nextId++,resource:'gold',progress:.5,entry};
  }
  // Closed rectangle exercises successive turns, including both ends of each run.
  for(let x=33;x<49;x++)add(x,50,1);for(let y=50;y<55;y++)add(49,y,2);
  for(let x=49;x>33;x--)add(x,55,3);for(let y=55;y>50;y--)add(33,y,0);
 }
 return state;
}
async function start(page:Page,stress=false,controlled=true){
 if(controlled)await page.clock.install();
 await page.addInitScript(state=>{if(!sessionStorage.getItem('beltFixture')){localStorage.setItem('villaze-v01',JSON.stringify(state));sessionStorage.setItem('beltFixture','1');}},fixture(stress));
 await page.route('**/src/main.ts*',async route=>{const r=await route.fetch();await route.fulfill({response:r,body:await r.text()+'\nwindow.beltScene=scene;'});});
 await page.goto('/');await page.waitForFunction(()=>(window as any).beltScene?.assets?.conveyors?.views.size>0);
 if(controlled)await page.clock.pauseAt(await page.evaluate(()=>Date.now()+500));
}
async function camera(page:Page,zoom:number){await page.evaluate(z=>{const s=(window as any).beltScene;s.targetZoom=z;s.zoomAnchor=null;s.cameras.main.setZoom(z).centerOn(42*32,43*32);s.constrainCamera();},zoom);}
test('douze orientations, phase commune, inversion, raccords, zooms et sauvegarde',async({page})=>{
 await page.setViewportSize({width:1600,height:1100});const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page);await camera(page,2);
 await page.clock.runFor(100);
 const inspected=await page.evaluate(()=>{
  const s=(window as any).beltScene,r=s.assets.conveyors;
  (window as any).beforeSprites=[...r.views.values()].map((v:any)=>v.sprite);
  return [...r.views.values()].map((v:any)=>({clip:v.clip,reverse:v.reverse,rotation:v.sprite.rotation,frame:Number(v.sprite.frame.name),size:[v.sprite.displayWidth,v.sprite.displayHeight],filter:v.sprite.texture.source[0].scaleMode,depth:v.sprite.depth}));
 });
 expect(inspected.every(v=>v.size[0]===32&&v.size[1]===32&&v.filter===1&&v.depth<6.5)).toBe(true);
 expect(inspected.filter(v=>v.clip==='corner').length).toBeGreaterThanOrEqual(8);
 for(let i=0;i<5;i++){
  await page.clock.runFor(110);
  const phases=await page.evaluate(()=>{
   const r=(window as any).beltScene.assets.conveyors,groups:any={};
   for(const v of r.views.values()){const group=v.clip+v.reverse;(groups[group]??=[]).push(Number(v.sprite.frame.name));}
   return groups;
  });
  for(const frames of Object.values(phases) as number[][])expect(new Set(frames).size).toBe(1);
  const corner=Object.entries(phases).filter(([k])=>k.startsWith('corner')) as [string,number[]][];
  const count=await page.evaluate(()=>(window as any).beltScene.anims.get('villaze:conveyor:corner').frames.length);
  expect(corner[0][1][0]+corner[1][1][0]).toBe(count-1);
  await page.screenshot({path:`${out}/orientations-phase-${i}.png`});
 }
 for(const zoom of [.5,1,2,3]){await camera(page,zoom);await page.clock.runFor(50);await page.screenshot({path:`${out}/zoom-${zoom}.png`});}
 const checks=await page.evaluate(()=>{
  const s=(window as any).beltScene,r=s.assets.conveyors,before=JSON.stringify(s.simulation.state);
  s.logistics.draw(1,null,0);
  return {unchanged:before===JSON.stringify(s.simulation.state),sameSprites:(window as any).beforeSprites.every((p:any,i:number)=>p===[...r.views.values()][i].sprite),animations:s.anims.anims.keys().filter((k:string)=>k.startsWith('villaze:conveyor:')).length};
 });expect(checks).toEqual({unchanged:true,sameSprites:true,animations:2});
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('villaze-v01')!).conveyors);
 await page.clock.resume();await page.reload();await page.waitForFunction(()=>(window as any).beltScene?.assets?.conveyors?.views.size>0);
 expect(await page.evaluate(()=>(window as any).beltScene.simulation.state.conveyors.length)).toBe(saved.length);
 expect(errors).toEqual([]);
});
test('600 convoyeurs : textures partagées, stabilité et coût du rendu',async({page})=>{
 await start(page,true,false);await camera(page,1);
 const metrics=await page.evaluate(()=>new Promise<any>(resolve=>{
  const s=(window as any).beltScene,r=s.assets.conveyors,sprites=[...r.views.values()].map((v:any)=>v.sprite),textures=s.textures.getTextureKeys(),times:number[]=[],intervals:number[]=[];
  let last=performance.now();
  function tick(){const now=performance.now();intervals.push(now-last);last=now;const t=performance.now();s.logistics.draw(1,null,0);times.push(performance.now()-t);
   if(times.length<90){requestAnimationFrame(tick);return;}
   times.sort((a,b)=>a-b);intervals.sort((a,b)=>a-b);
   resolve({count:r.views.size,animations:s.anims.anims.keys().filter((k:string)=>k.startsWith('villaze:conveyor:')).length,
    sameSprites:sprites.every((p:any,i:number)=>p===[...r.views.values()][i].sprite),texturesStable:JSON.stringify(textures)===JSON.stringify(s.textures.getTextureKeys()),
    timers:s.time._active.length+s.time._pendingInsertion.length,medianDrawMs:times[45],p95DrawMs:times[85],medianFrameMs:intervals[45],p95FrameMs:intervals[85]});
  }requestAnimationFrame(tick);
 }));
 expect(metrics.count).toBe(600);expect(metrics.sameSprites&&metrics.texturesStable).toBe(true);expect(metrics.animations).toBe(2);expect(metrics.timers).toBe(0);expect(metrics.p95DrawMs).toBeLessThan(50);
 await page.screenshot({path:`${out}/600-conveyors.png`});writeFileSync(`${out}/performance.json`,JSON.stringify(metrics,null,2)+'\n');
});
