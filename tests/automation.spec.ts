import {test,expect,type Page} from '@playwright/test';
import {solidPng} from './helpers/png';
import {Simulation,initialState,type State} from '../src/game/model';
import {benchmarkVillage} from '../src/game/benchmark.test-helpers';
import type {Direction} from '../src/game/automation';
function world(){const s=new Simulation(initialState(1));s.state.gold=10000;s.state.iron=10000;s.state.wheat=100;s.state.deposits=s.state.deposits.slice(0,5);[[24,23],[10,12],[33,6],[55,14],[80,10]].forEach(([x,y],i)=>{s.state.deposits[i].x=x;s.state.deposits[i].y=y;});s.invalidateWorld();return s;}
function build(s:Simulation,type:Parameters<Simulation['build']>[0],x:number,y:number,d:Direction=0){const error=s.build(type,x,y,d);if(error)throw new Error(error);return s.state.buildings.at(-1)!;}
function line(s:Simulation,p:number[][]){const error=s.buildConveyors(p.map(([x,y])=>({x,y})));if(error)throw new Error(error);}
async function start(page:Page,state:State,controlled=false){
 if(controlled){await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));}
 await page.addInitScript(data=>{if(sessionStorage.getItem('v04-fixture'))return;sessionStorage.setItem('v04-fixture','1');localStorage.setItem('villaze-v01',JSON.stringify(data));},state);
 await page.route('**/src/main.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.v04=scene;\n'});});
 await page.goto('/');
 if(controlled)await expect.poll(async()=>{await page.clock.runFor(50);return page.evaluate(()=>(window as any).v04?.sys?.isActive()&&!!(window as any).v04.buildingKey);}).toBeTruthy();
 await ready(page);
}
async function ready(page:Page){await page.waitForFunction(()=>(window as any).v04?.sys?.isActive()&&(window as any).v04.buildingKey);}
async function point(page:Page,x:number,y:number){const box=(await page.locator('canvas').boundingBox())!;const p=await page.evaluate(([x,y])=>{const c=(window as any).v04.cameras.main;return {x:((x+.5)*32-c.scrollX-c.width/2)*c.zoom+c.width/2,y:((y+.5)*32-c.scrollY-c.height/2)*c.zoom+c.height/2};},[x,y]);return {x:box.x+p.x,y:box.y+p.y};}
async function tile(page:Page,x:number,y:number){const p=await point(page,x,y);await page.mouse.click(p.x,p.y);}
async function trace(page:Page,p:number[][]){const first=await point(page,p[0][0],p[0][1]);await page.mouse.move(first.x,first.y);await page.mouse.down();for(const [x,y] of p.slice(1)){const next=await point(page,x,y);await page.mouse.move(next.x,next.y,{steps:1});}await page.mouse.up();}
async function advance(page:Page,ms:number){await page.clock.fastForward(ms);await page.clock.runFor(100);}
test('construction manuelle et chaîne Foreuse → Bras → Convoyeurs → Bras → Hôtel de ville',async({page})=>{
 const s=world();await start(page,s.state,true);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.getByRole('button',{name:'Foreuse · 100 or + 20 fer'}).click();await tile(page,24,23);
 await page.getByRole('button',{name:'Bras mécanique · 5 fer'}).click();await page.keyboard.press('r');await page.keyboard.press('r');await page.keyboard.press('r');await expect(page.locator('#placement-help')).toContainText('Ouest');await tile(page,23,23);
 await page.getByRole('button',{name:'Convoyeur · 2 fer/case'}).click();const scroll=await page.evaluate(()=>(window as any).v04.cameras.main.scrollX);
 const a=await point(page,22,23),b=await point(page,20,23),c=await point(page,20,22);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:1});await page.mouse.move(c.x,c.y,{steps:1});
 await expect(page.locator('#construction-cost')).toContainText('8 fer');expect(await page.evaluate(()=>(window as any).v04.cameras.main.scrollX)).toBe(scroll);await page.mouse.up();
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.conveyors.length)).toBe(4);
 await page.getByRole('button',{name:'Bras mécanique · 5 fer'}).click();await page.keyboard.press('r');await tile(page,20,21);
 await page.getByRole('button',{name:'Annuler (Échap)'}).click();await tile(page,23,23);await expect(page.locator('#selection h2')).toHaveText('Bras mécanique');
 await page.getByRole('combobox',{name:'Filtre du bras'}).selectOption('iron');
 const before=await page.evaluate(()=>(window as any).v04.simulation.state.iron);await advance(page,20000);
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.iron)).toBeGreaterThan(before);
 await tile(page,22,23);await expect(page.locator('#selection')).toContainText('Direction : Ouest');
 await page.clock.resume();await page.reload();await ready(page);await tile(page,23,23);await expect(page.getByRole('combobox',{name:'Filtre du bras'})).toHaveValue('iron');
 await page.screenshot({path:'test-results/v04-iron.png'});expect(errors).toEqual([]);
});
test('tracé continu, raccourcissement, annulation et caméra sans dépenses invalides',async({page})=>{
 await start(page,world().state);await page.getByRole('button',{name:'Convoyeur · 2 fer/case'}).click();const before=await page.evaluate(()=>(window as any).v04.simulation.state.iron);
 const a=await point(page,28,24),b=await point(page,31,24),back=await point(page,29,24);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:1});await expect(page.locator('#construction-cost')).toContainText('8 fer');await page.mouse.move(back.x,back.y,{steps:1});await expect(page.locator('#construction-cost')).toContainText('4 fer');await page.mouse.up();
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.iron)).toBe(before-4);
 await trace(page,[[18,18],[20,18]]);expect(await page.evaluate(()=>(window as any).v04.simulation.state.iron)).toBe(before-4);await expect(page.getByRole('status')).toContainText('invalide');
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y);await page.keyboard.press('Escape');await page.mouse.up();expect(await page.evaluate(()=>(window as any).v04.simulation.state.conveyors.length)).toBe(2);
 await page.getByRole('button',{name:'Convoyeur · 2 fer/case'}).click();const old=await page.evaluate(()=>(window as any).v04.cameras.main.scrollX);await page.mouse.move(a.x,a.y);await page.mouse.down({button:'right'});await page.mouse.move(a.x+80,a.y);await page.mouse.up({button:'right'});expect(await page.evaluate(()=>(window as any).v04.cameras.main.scrollX)).not.toBe(old);
 await page.mouse.wheel(0,-300);await page.waitForTimeout(600);await trace(page,[[27,25],[28,25]]);expect(await page.evaluate(()=>(window as any).v04.simulation.state.conveyors.length)).toBe(4);
});
test('moissonneuse, réserve alimentaire stratégique et consommation locale',async({page})=>{
 const s=world();s.state.villagers=[];build(s,'field',26,16);const machine=build(s,'harvester',26,16);build(s,'inserter',27,18,2);line(s,[[27,19],[28,19],[29,19],[30,19],[31,19]]);build(s,'inserter',32,19,1);const w=build(s,'warehouse',33,18);s.spawn();const human=s.humans[0];human.x=45;human.y=20;human.food!.mealClock=29.9;s.state.wheat=0;await start(page,s.state,true);
 await tile(page,33,18);await page.getByLabel('Réserve alimentaire minimale').fill('15');await page.getByLabel('Réserve alimentaire minimale').press('Tab');
 let reserved=false;for(let i=0;i<30;i++){await advance(page,500);reserved=await page.evaluate(id=>(window as any).v04.simulation.reservedFood(id)>0,w.id);if(reserved)break;}expect(reserved).toBe(true);
 await tile(page,33,18);await expect(page.locator('#selection')).toContainText('Blé réservé : 1');
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.wheat)).toBe(0);await advance(page,10000);
 const food=await page.evaluate(()=>(window as any).v04.simulation.humans[0].food);expect(food.hungryFor).toBeNull();
 await tile(page,26,16);await expect(page.locator('#selection h2')).toHaveText('Moissonneuse');await expect(page.locator('#selection')).toContainText('0.5 blé/s');
 await page.screenshot({path:'test-results/v04-wheat.png'});await page.clock.resume();await page.reload();await ready(page);await tile(page,33,18);await expect(page.getByLabel('Réserve alimentaire minimale')).toHaveValue('15');
});
test('deux productions fusionnent vers un stockage commun',async({page})=>{
 await page.clock.install();const s=world();s.state.villagers=[];const a=build(s,'warehouse',40,38);a.inventory!.iron=40;build(s,'inserter',42,39,1);line(s,[[43,39],[44,39],[44,38]]);build(s,'inserter',44,37,0);const w=build(s,'warehouse',43,35);build(s,'field',40,43);build(s,'harvester',40,43);build(s,'inserter',41,42,0);line(s,[[41,41],[42,41],[43,41],[44,41],[44,40],[44,39]]);await start(page,s.state);await advance(page,50000);
 const stock=await page.evaluate(id=>(window as any).v04.simulation.state.buildings.find((b:any)=>b.id===id).inventory,w.id);expect(stock.iron).toBeGreaterThan(0);expect(stock.wheat).toBeGreaterThan(0);
 const box=(await page.locator('canvas').boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,10000);await page.clock.runFor(1000);await tile(page,44,39);await expect(page.locator('#selection')).toContainText('Direction : Nord');await page.screenshot({path:'test-results/v04-merge.png'});
});
test('benchmark graphique : 100 villageois, 1100 convoyeurs et 100 bras',async({page})=>{
 test.setTimeout(120000);const s=benchmarkVillage();for(let i=0;i<250;i++)s.step(.1);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,s.state);
 const box=(await page.locator('canvas').boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,10000);await page.waitForTimeout(1000);
 await page.evaluate(()=>{const scene=(window as any).v04,original=scene.sys.sceneUpdate;(window as any).v04Cpu=[];scene.sys.sceneUpdate=function(...args:unknown[]){const before=performance.now();original.apply(this,args);(window as any).v04Cpu.push(performance.now()-before);};});
 const result=await page.evaluate(()=>new Promise<{frame:number;p95:number;cpu:number;cpu95:number}>(resolve=>{const frames:number[]=[];let last=performance.now();function frame(){const now=performance.now();frames.push(now-last);last=now;if(frames.length<120){requestAnimationFrame(frame);return;}const cpu=(window as any).v04Cpu as number[];frames.sort((a,b)=>a-b);cpu.sort((a,b)=>a-b);resolve({frame:frames[60],p95:frames[114],cpu:cpu[Math.floor(cpu.length/2)],cpu95:cpu[Math.floor(cpu.length*.95)]});}requestAnimationFrame(frame);}));
 console.info('Benchmark Chromium V0.4 (ms) :',result,'rendu',await page.evaluate(()=>(window as any).v04.game.renderer.type===2?'WebGL':'Canvas'));expect(result.cpu95).toBeLessThan(200);expect(await page.evaluate(()=>(window as any).v04.simulation.state.villagers.length)).toBe(100);expect(errors).toEqual([]);await page.screenshot({path:'test-results/v04-benchmark.png'});
});

test('sprites logistiques facultatifs : chargement, rotations et ressources visibles',async({page})=>{
 const s=world();s.state.villagers=[];build(s,'field',26,16);const harvester=build(s,'harvester',26,16);const arm=build(s,'inserter',27,18,2);line(s,[[27,19],[28,19],[28,18]]);
 const images:Record<string,[number,number]>={
  '/assets/buildings/harvester.png':[96,64],'/assets/logistics/inserter-base.png':[32,32],'/assets/logistics/inserter-arm.png':[16,32],
  '/assets/logistics/conveyor-straight.png':[32,32],'/assets/logistics/conveyor-corner.png':[32,32],'/assets/resources/wheat.png':[16,16],
 };
 await page.route('**/src/game/asset-renderer.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace(/const files = [\s\S]*?;\n/,`const files = new Set(${JSON.stringify(Object.keys(images))});\n`)});});
 await page.route(/\/assets\/.*\.png$/,async route=>{const path=new URL(route.request().url()).pathname;if(path.startsWith('/assets/logistics/conveyors/')){await route.continue();return;}const size=images[path];if(!size){await route.abort();return;}await route.fulfill({contentType:'image/png',body:solidPng(size[0],size[1],[160,140,60,255])});});
 await start(page,s.state,true);await advance(page,2600);
 const result=await page.evaluate(([machineId,armId])=>{const a=(window as any).v04.assets,m=a.buildingImages.get(machineId),base=a.buildingImages.get(armId);return {machine:[m.displayWidth,m.displayHeight],rotation:base.rotation,belts:a.conveyors.views.size,arms:a.logisticsImages.arm.size,items:a.logisticsImages.item.size,nearest:m.texture.source[0].scaleMode};},[harvester.id,arm.id]);
 expect(result).toEqual({machine:[96,64],rotation:-Math.PI,belts:3,arms:1,items:1,nearest:1});
 await page.screenshot({path:'test-results/v04-optional-assets.png'});
});

test('récupération explicite avant démolition et annulation hors de la carte',async({page})=>{
 await page.clock.install();const s=world();line(s,[[30,25]]);s.state.conveyors[0].item={id:s.state.nextId++,resource:'wheat',progress:1,entry:2};
 await start(page,s.state);await tile(page,30,25);const wheat=s.state.wheat,iron=s.state.iron;
 await page.getByRole('button',{name:'Supprimer · +1 fer'}).click();await expect(page.locator('#selection')).toContainText('Récupérez');
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.conveyors.length)).toBe(1);
 await page.getByRole('button',{name:'Récupérer la ressource'}).click();await expect(page.getByRole('button',{name:'Récupérer la ressource'})).toBeDisabled();
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.wheat)).toBe(wheat);await advance(page,20000);
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.wheat)).toBe(wheat+1);
 await page.getByRole('button',{name:'Confirmer le démontage',exact:true}).click();expect(await page.evaluate(()=>(window as any).v04.simulation.state.iron)).toBe(iron+1);
 await page.getByRole('button',{name:'Convoyeur · 2 fer/case'}).click();const p=await point(page,29,25);await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(1300,790);await page.mouse.up();
 expect(await page.evaluate(()=>(window as any).v04.simulation.state.conveyors.length)).toBe(0);expect(await page.evaluate(()=>(window as any).v04.simulation.state.iron)).toBe(iron+1);
 await expect(page.getByRole('status')).toContainText('annulé');
});
