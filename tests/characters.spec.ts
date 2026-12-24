import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { solidPng } from './helpers/png';
const out = 'docs/human-animation';
mkdirSync(out, { recursive: true });
function fixture(count = 4, scatter = false) {
  const fields = count > 4 ? Array.from({length:Math.ceil(count/2)},(_,i)=>({id:3000+i,type:'field',x:22+4*(i%10),y:6+4*Math.floor(i/10)}))
    : [{id:3000,type:'field',x:23,y:19},{id:3001,type:'field',x:30,y:19}];
  const houses = Array.from({length:Math.max(1,Math.ceil((count-2)/4))},(_,i)=>({id:2000+i,type:'house',x:10+3*(i%5),y:30+3*Math.floor(i/5)}));
  return {version:3,seed:17,gold:10000,wheat:10000,iron:1000,nextId:10000,autoBirth:false,birthClock:0,foodClock:0,taxClock:0,
    shortage:false,famineClock:0,deathClock:0,rescueClock:0,lostCargo:{wheat:0,iron:0},
    buildings:[{id:1,type:'hall',x:18,y:18},...fields,...houses,...(count<=4?[{id:4000,type:'warehouse',x:26,y:22,inventory:{wheat:0,iron:0}}]:[])],
    deposits:[{id:-1,type:'deposit',x:count>4?80:24,y:count>4?80:23},{id:-2,type:'deposit',x:85,y:85},{id:-3,type:'deposit',x:90,y:90}],
    villagers:Array.from({length:count},(_,i)=>({id:100+i,kind:'human',x:scatter?35+2*(i%10):18+i,y:scatter?35+2*Math.floor(i/10):21,
      fieldId:scatter?fields[Math.floor(i/2)].id:null,phase:scatter?'outbound':'idle',path:[],work:0,cargo:0,cargoType:'wheat',deliveryId:null,problem:null,idle:0}))};
}
async function start(page: Page, count=4, scatter=false, controlled=true) {
  if (controlled) await page.clock.install();
  await page.addInitScript(data=>{if(sessionStorage.getItem('characters'))return;sessionStorage.setItem('characters','1');localStorage.setItem('villaze-v01',JSON.stringify(data));},fixture(count,scatter));
  await page.route('**/src/main.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.charScene=scene;\n'});});
  await page.goto('/');
  await page.waitForFunction(()=>(window as any).charScene?.assets?.workerImages.size>0);
  if(controlled) await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
}
async function camera(page: Page, zoom: number, x: number, y: number) {
  await page.evaluate(({zoom,x,y})=>{const s=(window as any).charScene;s.targetZoom=zoom;s.zoomAnchor=null;s.cameras.main.setZoom(zoom);s.constrainCamera();s.cameras.main.centerOn(x*32,y*32);s.constrainCamera();},{zoom,x,y});
}
async function poses(page: Page) {
  return page.evaluate(()=>{
    const s=(window as any).charScene;
    return [...s.assets.characters.views.entries()].map(([id,v]:any)=>({id,key:v.sprite.texture.key,frame:v.sprite.frame.name,facing:v.motion.facing,moving:v.motion.moving,phase:v.motion.phase,
      width:v.sprite.displayWidth,height:v.sprite.displayHeight,feet:v.sprite.originY*32,x:v.sprite.x,y:v.sprite.y,filter:v.sprite.texture.source[0].scaleMode,anchor:s.assets.characters.cargoAnchor(id)}));
  });
}
test('quatre marches, arrêts, reprises, huit orientations, cargaisons et pause',async({page})=>{
  test.setTimeout(120000);await page.setViewportSize({width:1600,height:1000});
  await page.route('**/src/game/asset-renderer.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace(/const files = [\s\S]*?;\n/,m=>m+'files.add("/assets/resources/wheat-cargo.png");files.add("/assets/resources/iron-cargo.png");\n')});});
  await page.route('**/assets/resources/*-cargo.png',route=>route.fulfill({contentType:'image/png',body:solidPng(16,16,route.request().url().includes('iron')?[156,111,158,255]:[233,195,68,255])}));
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page);
  await page.evaluate(()=>{
    const s=(window as any).charScene;
    const starts=[[35,35],[45,35],[35,45],[45,40]],vectors=[[1,0],[-1,0],[0,-1],[0,1]];
    s.simulation.state.villagers.forEach((v:any,i:number)=>{[v.x,v.y]=starts[i];v.phase='idle';v.fieldId=null;v.idle=0;v.cargo=i%2+1;v.cargoType=i%2?'iron':'wheat';
      v.path=Array.from({length:8},(_,n)=>({x:v.x+vectors[i][0]*(n+1),y:v.y+vectors[i][1]*(n+1)}));});
    s.interpolation.reset();s.assets.rebaseWorkers();s.hooks.select(100);
    (window as any).characterSprites=[...s.assets.workerImages.values()];
    (window as any).animationKeys=s.anims.anims.keys().filter((k:string)=>k.startsWith('villaze:character:'));
  });
  await camera(page,2.5,40,40);await page.clock.runFor(450);
  let current=await poses(page);
  expect(current.map(p=>p.facing)).toEqual(['east','west','north','south']);
  expect(current.every(p=>p.moving&&p.filter===1&&p.width===32&&p.height===32)).toBe(true);
  expect(current[0].anchor.x).toBeGreaterThan(0);expect(current[1].anchor.x).toBeLessThan(0);
  expect(current[2].anchor.depth).toBeLessThan(4);expect(current[3].anchor.depth).toBeGreaterThan(4);
  const cargoDepths=await page.evaluate(()=>[...(window as any).charScene.assets.cargoImages.values()].map((v:any)=>v.depth));
  expect(cargoDepths).toEqual([6,6,3.8,6]);
  const indices=current.map(()=>new Set<number>());
  for(let i=0;i<8;i++){
    await page.clock.runFor(50);current=await poses(page);current.forEach((p,j)=>indices[j].add(Number(p.frame)));
    if(i%2===0)await page.screenshot({path:`${out}/directions-phase-${i}.png`});
  }
  indices.forEach(set=>expect(set.size).toBeGreaterThanOrEqual(6));
  const frozen=await poses(page);await page.waitForTimeout(100);expect(await poses(page)).toEqual(frozen);
  // Visibility pause must not create artificial gait distance when interpolation is rebased.
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
  await page.clock.runFor(800);expect(await poses(page)).toEqual(frozen);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});
  await page.clock.runFor(150);
  await page.evaluate(()=>{const s=(window as any).charScene;for(const v of s.simulation.state.villagers){v.path=[];v.phase='idle';v.idle=0;}});
  await page.clock.runFor(250);current=await poses(page);
  expect(current.map(p=>p.facing)).toEqual(['east','west','north','south']);expect(current.every(p=>!p.moving&&p.key.endsWith(':idle.png'))).toBe(true);
  expect(current.map(p=>Number(p.frame))).toEqual([2,6,4,0]);
  await page.screenshot({path:`${out}/stopped.png`});
  // Turn toward a work focus through all eight static orientations without changing simulation data.
  const rotations=await page.evaluate(()=>{
    const s=(window as any).charScene,v=s.simulation.state.villagers[0],position=s.workerPosition(v),saved=JSON.stringify(s.simulation.state);
    const vectors=[[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]],frames=[];
    for(const [x,y] of vectors){s.assets.worker(v,position,.1,(position.x+.5)*32+x*32,(position.y+.5)*32+y*32);frames.push(s.assets.workerImages.get(v.id).frame.name);}
    return {frames,unchanged:saved===JSON.stringify(s.simulation.state),sameSprites:(window as any).characterSprites.every((p:any,i:number)=>p===[...s.assets.workerImages.values()][i]),animations:s.anims.anims.keys().filter((k:string)=>k.startsWith('villaze:character:')).length};
  });
  expect(rotations.frames).toEqual([0,1,2,3,4,5,6,7]);expect(rotations.unchanged).toBe(true);expect(rotations.sameSprites).toBe(true);expect(rotations.animations).toBe(4);
  await page.evaluate(()=>{const s=(window as any).charScene;for(const v of s.simulation.state.villagers){v.path=[{x:Math.round(v.x),y:Math.round(v.y)+3}];v.idle=0;}});
  await page.clock.runFor(350);expect((await poses(page)).every(p=>p.moving&&p.facing==='south')).toBe(true);
  for(const zoom of [.5,1,2,3]){await camera(page,zoom,40,40);await page.clock.runFor(50);await page.screenshot({path:`${out}/zoom-${zoom}.png`});}
  expect(errors).toEqual([]);
});

test('agriculture, transport de fer et de blé, déplacements alimentaires réels',async({page})=>{
  test.setTimeout(120000);await start(page);
  await page.evaluate(()=>{
    const s=(window as any).charScene,vs=s.simulation.state.villagers;
    vs.forEach((v:any,i:number)=>{v.x=18+i;v.y=21;v.path=[];v.fieldId=i<2?3000:-1;v.phase='outbound';v.food.mealClock=0;});
    vs[3].food.mealClock=29.9;s.interpolation.reset();s.assets.rebaseWorkers();s.hooks.select(vs[3].id);
  });
  await camera(page,2,22,22);
  const found={food:false,wheat:false,iron:false,working:false};
  for(let i=0;i<110&&Object.values(found).some(v=>!v);i++){
    await page.clock.fastForward(250);await page.clock.runFor(34);
    const state=await page.evaluate(()=>{
      const s=(window as any).charScene;
      return s.simulation.state.villagers.map((v:any)=>({id:v.id,hungry:v.food?.hungryFor!==null,foodPath:v.food?.path.length??0,phase:v.phase,cargo:v.cargo,type:v.cargoType,moving:s.assets.characters.views.get(v.id)?.motion.moving}));
    });
    for(const v of state){
      if(v.hungry&&v.foodPath&&v.moving&&!found.food){found.food=true;await page.screenshot({path:`${out}/food-movement.png`});}
      if(v.cargo&&v.type==='wheat'&&v.moving&&!found.wheat){found.wheat=true;await page.screenshot({path:`${out}/wheat-transport.png`});}
      if(v.cargo&&v.type==='iron'&&v.moving&&!found.iron){found.iron=true;await page.screenshot({path:`${out}/iron-transport.png`});}
      if(v.phase==='working'&&!v.moving)found.working=true;
    }
  }
  expect(found).toEqual({food:true,wheat:true,iron:true,working:true});
});

for(const missing of ['walk','idle'] as const)test(`textures partielles : repli ${missing}`,async({page})=>{
  await page.route('**/assets/characters/human/'+(missing==='idle'?'idle.png':'walk-east.png'),route=>route.fulfill({status:404,body:'missing fixture'}));
  if(missing==='idle'){
    await page.route('**/src/game/asset-renderer.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace(/const files = [\s\S]*?;\n/,m=>m+'files.add("/assets/characters/human.png");\n')});});
    await page.route('**/assets/characters/human.png',route=>route.fulfill({contentType:'image/png',body:solidPng(32,32,[60,100,150,255])}));
  }
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page);
  await page.evaluate(()=>{const s=(window as any).charScene;for(const v of s.simulation.state.villagers){v.path=[{x:v.x+3,y:v.y}];v.phase='idle';v.fieldId=null;v.idle=0;}});
  await page.clock.runFor(450);
  const textures=await page.evaluate(()=>[...(window as any).charScene.assets.workerImages.values()].map((v:any)=>v.texture.key));
  expect(textures.every(key=>key===(missing==='idle'?'villaze:human':'villaze:character:human:idle.png'))).toBe(true);expect(errors).toEqual([]);
});

test('100 humains : textures partagées, cycles décalés et sprites conservés',async({page})=>{
  test.setTimeout(120000);await page.setViewportSize({width:1600,height:1000});await start(page,100,true,false);await camera(page,1.3,44,42);
  await page.waitForTimeout(1000);
  await page.evaluate(()=>{const s=(window as any).charScene;(window as any).spritesBefore=[...s.assets.workerImages.values()];(window as any).updates=[];const update=s.sys.sceneUpdate;s.sys.sceneUpdate=function(...args:any[]){const t=performance.now();update.apply(this,args);(window as any).updates.push(performance.now()-t);};});
  await page.screenshot({path:`${out}/100-humans.png`});
  const metrics=await page.evaluate(()=>new Promise<any>(resolve=>{const intervals:number[]=[];let last=performance.now();function tick(){const now=performance.now();intervals.push(now-last);last=now;if(intervals.length<60){requestAnimationFrame(tick);return;}
    const s=(window as any).charScene,views=[...s.assets.characters.views.values()] as any[],updates=(window as any).updates.sort((a:number,b:number)=>a-b);intervals.sort((a,b)=>a-b);
    resolve({humans:s.simulation.humans.length,sprites:s.assets.workerImages.size,views:views.length,sameSprites:(window as any).spritesBefore.every((p:any,i:number)=>p===[...s.assets.workerImages.values()][i]),
      textures:new Set(views.map(v=>v.sprite.texture.key)).size,frames:new Set(views.map(v=>v.sprite.frame.name)).size,animations:s.anims.anims.keys().filter((k:string)=>k.startsWith('villaze:character:')).length,
      medianFrameMs:intervals[30],p95FrameMs:intervals[57],medianUpdateMs:updates[Math.floor(updates.length/2)],p95UpdateMs:updates[Math.floor(updates.length*.95)]});}requestAnimationFrame(tick);}));
  expect(metrics.humans).toBe(100);expect(metrics.sprites).toBe(100);expect(metrics.views).toBe(100);expect(metrics.sameSprites).toBe(true);
  expect(metrics.textures).toBeLessThanOrEqual(5);expect(metrics.animations).toBe(4);expect(metrics.frames).toBeGreaterThan(1);expect(metrics.p95UpdateMs).toBeLessThan(250);
  writeFileSync(`${out}/performance.json`,JSON.stringify(metrics,null,2)+'\n');
});
