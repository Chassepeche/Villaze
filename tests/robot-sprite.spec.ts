import {test,expect,type Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {Simulation,initialState} from '../src/game/model';
const out='docs/robot-sprite';mkdirSync(out,{recursive:true});
async function start(page:Page,missing=false){
 await page.setViewportSize({width:1440,height:1000});await page.clock.install();
 const s=new Simulation(initialState(17));s.state.wheat=12;s.spawn();s.humans[0].x=19;s.humans[0].y=23;
 await page.addInitScript(state=>{if(sessionStorage.getItem('drone-fixture'))return;localStorage.setItem('villaze-v01',JSON.stringify(state));sessionStorage.setItem('drone-fixture','1');},s.state);
 await page.route('**/src/main.ts*',async route=>{const r=await route.fetch();await route.fulfill({response:r,body:await r.text()+'\nwindow.droneScene=scene;'});});
 if(missing)await page.route('**/assets/characters/robot/idle.png',route=>route.fulfill({status:404,body:'missing fixture'}));
 await page.goto('/');await page.waitForFunction(()=>(window as any).droneScene?.buildingKey);
 if(!missing)await page.waitForFunction(()=>(window as any).droneScene.assets.robots.views.size===1);
 await page.clock.pauseAt(await page.evaluate(()=>Date.now()+500));await camera(page,2);
}
async function camera(page:Page,zoom:number){await page.evaluate(z=>{const s=(window as any).droneScene;s.targetZoom=z;s.zoomAnchor=null;s.cameras.main.setZoom(z).centerOn(20*32,22*32);s.constrainCamera();},zoom);await page.clock.runFor(100);}
async function clickWorld(page:Page,x:number,y:number,button:'left'|'right'='left'){
 const p=await page.evaluate(([x,y])=>{const c=(window as any).droneScene.cameras.main;return {x:(x-c.scrollX-c.width/2)*c.zoom+c.width/2,y:(y-c.scrollY-c.height/2)*c.zoom+c.height/2};},[x,y]);
 const b=(await page.locator('canvas').boundingBox())!;await page.mouse.click(b.x+p.x,b.y+p.y,{button});
}
async function pose(page:Page){return page.evaluate(()=>{const s=(window as any).droneScene,v=s.simulation.robots[0],view=s.assets.robots.views.get(v.id),i=view.sprite;return {facing:view.motion.facing,moving:view.motion.moving,offset:view.motion.offsetY,ground:{...view.ground},frame:Number(i.frame.name),key:i.texture.key,size:[i.displayWidth,i.displayHeight],origin:[i.originX,i.originY],filter:i.texture.source[0].scaleMode,command:v.robotCommand??null,x:i.x,y:i.y,hasAnimationPlayer:!!i.anims};});}
test('drone réel : quatre directions, arrêt, texture réutilisée et aucune marche',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page);
 const original=await pose(page);expect(original.key).toBe('villaze:character:robot:idle.png');
 await page.evaluate(()=>{const s=(window as any).droneScene;(window as any).droneImage=s.assets.workerImages.get(2);(window as any).droneTextures=s.textures.getTextureKeys();});
 await clickWorld(page,original.ground.x,original.ground.y-17);await expect(page.locator('#selection h2')).toContainText('Robot');
 for(const [x,y,direction,frame] of [[25,21,'east',1],[17,21,'west',3],[17,27,'south',0],[17,21,'north',2]] as const){
  await clickWorld(page,(x+.5)*32,(y+.5)*32,'right');
  await expect.poll(async()=>{await page.clock.runFor(100);const p=await pose(page);return p.moving?p.facing:'stopped';}).toBe(direction);
  const moving=await pose(page);expect(moving.frame).toBe(frame);expect(moving.size).toEqual([32,32]);expect(moving.origin).toEqual(original.origin);expect(moving.filter).toBe(1);expect(moving.hasAnimationPlayer).toBe(false);
  await page.screenshot({path:`${out}/moving-${direction}.png`});
  await page.clock.fastForward(4000);await page.clock.runFor(100);
  await expect.poll(async()=>{await page.clock.runFor(50);return (await pose(page)).command;}).toBeNull();
  const stopped=await pose(page);expect(stopped.facing).toBe(direction);const offset=stopped.offset;await page.clock.runFor(300);const hovering=await pose(page);expect(hovering.facing).toBe(direction);expect(hovering.offset).not.toBe(offset);
  await page.screenshot({path:`${out}/idle-${direction}.png`});
 }
 const reused=await page.evaluate(()=>{const s=(window as any).droneScene;return {same:(window as any).droneImage===s.assets.workerImages.get(2),textures:JSON.stringify((window as any).droneTextures)===JSON.stringify(s.textures.getTextureKeys()),timers:s.time._active.length+s.time._pendingInsertion.length,robotAnimations:s.anims.anims.keys().filter((k:string)=>k.includes('robot')).length};});
 expect(reused).toEqual({same:true,textures:true,timers:0,robotAnimations:0});expect(errors).toEqual([]);
});
test('lévitation purement visuelle : sélection fixe, cargaison, ombre et sauvegarde',async({page})=>{
 await start(page);
 const result=await page.evaluate(()=>{
  const s=(window as any).droneScene,v=s.simulation.robots[0],p=s.workerPosition(v),a=s.assets,before=JSON.stringify(s.simulation.state),values:any[]=[];
  for(let n=0;n<40;n++){
   a.beginWorkersFrame();a.worker(v,p,.06);const view=a.robots.views.get(v.id),ground=view.ground,anchor=a.robots.cargoAnchor(v.id);
   values.push({x:view.sprite.x,y:view.sprite.y,ground:{...ground},offset:view.motion.offsetY,selectGround:a.workerContains(v.id,ground),selectBody:a.workerContains(v.id,{x:ground.x,y:ground.y-17}),miss:a.workerContains(v.id,{x:ground.x+30,y:ground.y}),cargoY:anchor.y});
  }
  return {unchanged:before===JSON.stringify(s.simulation.state),values,shadowDepth:a.robots.shadow.depth,spriteDepth:a.workerImages.get(v.id).depth};
 });
 expect(result.unchanged).toBe(true);expect(result.shadowDepth).toBeLessThan(result.spriteDepth);
 expect(new Set(result.values.map(p=>p.y)).size).toBeGreaterThan(30);expect(new Set(result.values.map(p=>p.ground.y)).size).toBe(1);
 expect(result.values.every(p=>p.selectGround&&p.selectBody&&!p.miss)).toBe(true);expect(result.values.every(p=>Math.abs(p.y-p.ground.y-p.offset)<1e-8)).toBe(true);
 for(const p of result.values)expect(p.cargoY-p.offset).toBeCloseTo(-12,10);
 const snapshot=await pose(page);await clickWorld(page,snapshot.ground.x,snapshot.ground.y-17);await expect(page.locator('#selection h2')).toContainText('Robot');
 await page.clock.runFor(1200);const second=await pose(page);await page.keyboard.press('Escape');await clickWorld(page,second.ground.x,second.ground.y-17);await expect(page.locator('#selection h2')).toContainText('Robot');
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('villaze-v01')!));expect(saved.villagers[0]).not.toHaveProperty('hover');
 await page.clock.resume();await page.reload();await page.waitForFunction(()=>(window as any).droneScene?.assets?.robots.views.size===1);expect((await pose(page)).key).toBe(snapshot.key);
 writeFileSync(`${out}/visual-checks.json`,JSON.stringify({logicalStateUnchanged:result.unchanged,selectionIndependentOfHover:true,shadowDepth:result.shadowDepth,spriteDepth:result.spriteDepth,frames:4,canvas:[48,48],display:[32,32],timers:0},null,2)+'\n');
});
test('comparaison avec un humain, transparence et zooms 0,2 à 3',async({page})=>{
 await start(page);
 const dimensions=await page.evaluate(()=>{const s=(window as any).droneScene,r=s.assets.workerImages.get(2),h=s.assets.workerImages.get(s.simulation.humans[0].id);return {robot:[r.displayWidth,r.displayHeight],human:[h.displayWidth,h.displayHeight],humanKey:h.texture.key};});
 expect(dimensions.robot).toEqual(dimensions.human);expect(dimensions.humanKey).toContain('villaze:character:human:');
 for(const zoom of [.2,.5,1,1.5,2,3]){await camera(page,zoom);const p=await pose(page);expect(p.filter).toBe(1);expect(p.size).toEqual([32,32]);await page.screenshot({path:`${out}/zoom-${zoom}.png`});}
});
test('spritesheet absente : ancien repli et commandes conservés',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,true);
 expect(await page.evaluate(()=>(window as any).droneScene.assets.robots.views.size)).toBe(0);
 const v=await page.evaluate(()=>{const s=(window as any).droneScene;return s.workerPosition(s.simulation.robots[0]);});await clickWorld(page,(v.x+.5)*32,(v.y+.5)*32);await expect(page.locator('#selection h2')).toContainText('Robot');
 await clickWorld(page,24.5*32,21.5*32,'right');expect(await page.evaluate(()=>(window as any).droneScene.simulation.robots[0].robotCommand.kind)).toBe('move');expect(errors).toEqual([]);
});
