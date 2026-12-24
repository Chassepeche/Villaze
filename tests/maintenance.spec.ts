import {test,expect,type Page} from '@playwright/test';
import {Simulation,initialState,type State} from '../src/game/model';
function world(){const s=new Simulation(initialState(1));s.state.gold=10000;s.state.iron=10000;s.state.wheat=100;return s;}
async function start(page:Page,state:State){
 await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
 await page.addInitScript(data=>{if(sessionStorage.getItem('maintenance-fixture'))return;sessionStorage.setItem('maintenance-fixture','1');localStorage.setItem('villaze-v01',JSON.stringify(data));},state);
 await page.route('**/src/main.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.maintenance=scene;\n'});});
 await page.goto('/');await expect.poll(async()=>{await page.clock.runFor(50);return page.evaluate(()=>(window as any).maintenance?.sys?.isActive()&&!!(window as any).maintenance.buildingKey);}).toBeTruthy();
}
async function point(page:Page,x:number,y:number){const box=(await page.locator('canvas').boundingBox())!;const p=await page.evaluate(([x,y])=>{const c=(window as any).maintenance.cameras.main;return {x:((x+.5)*32-c.scrollX-c.width/2)*c.zoom+c.width/2,y:((y+.5)*32-c.scrollY-c.height/2)*c.zoom+c.height/2};},[x,y]);return {x:box.x+p.x,y:box.y+p.y};}
async function tile(page:Page,x:number,y:number){const p=await point(page,x,y);await page.mouse.click(p.x,p.y);}
async function run(page:Page,ms:number){await page.clock.fastForward(ms);await page.clock.runFor(100);}
for(const zoom of [1,.5,2.5])test(`démolition et reconstruction d’un champ exploité au zoom ${zoom}`,async({page})=>{
 const s=world();expect(s.build('field',23,19)).toBeNull();const id=s.state.buildings.at(-1)!.id;s.assign(id);const bot=s.robots[0];bot.x=22;bot.y=19;bot.phase='working';bot.work=2;const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,s.state);
 const p=await point(page,23,19);await page.mouse.move(p.x,p.y);await page.mouse.wheel(0,-Math.log(zoom)/.0015);await page.clock.runFor(900);
 await tile(page,23,19);await page.getByRole('button',{name:'Démonter',exact:true}).click();await expect(page.locator('#selection')).toContainText('Remboursement : 0 fer');
 await page.getByRole('button',{name:'Confirmer le démontage',exact:true}).click();
 expect(await page.evaluate(id=>(window as any).maintenance.simulation.state.buildings.some((b:any)=>b.id===id),id)).toBe(false);
 expect(await page.evaluate(()=>(window as any).maintenance.simulation.robots[0].fieldId)).toBeNull();
 await page.getByRole('button',{name:'Champ de blé · 25 or'}).click();await tile(page,23,19);await expect(page.getByRole('status')).toContainText('construit');
 await page.keyboard.press('Escape');await tile(page,23,19);await page.getByRole('button',{name:'Affecter un villageois',exact:true}).click();await run(page,2000);
 const result=await page.evaluate(()=>(window as any).maintenance.simulation.robots[0]);expect(result.fieldId).not.toBe(id);expect(result.fieldId).not.toBeNull();expect(errors).toEqual([]);
 await page.locator('canvas').screenshot({path:`test-results/v041-demolition-${zoom}.png`});
});
test('démolition : hall protégé et gestes distincts pour les deux couches',async({page})=>{
 const s=world();s.build('field',23,19);const field=s.state.buildings.at(-1)!;s.build('harvester',23,19);const machine=s.state.buildings.at(-1)!;await start(page,s.state);
 await tile(page,19,19);await expect(page.locator('#selection')).toContainText('Indestructible');await expect(page.getByRole('button',{name:'Démonter',exact:true})).toHaveCount(0);
 await tile(page,23,19);await page.getByRole('button',{name:'Démonter',exact:true}).click();await page.getByRole('button',{name:'Confirmer le démontage',exact:true}).dblclick();await page.clock.runFor(100);
 expect(await page.evaluate(([m,f])=>{const buildings=(window as any).maintenance.simulation.state.buildings;return [buildings.some((b:any)=>b.id===m),buildings.some((b:any)=>b.id===f)];},[machine.id,field.id])).toEqual([false,true]);
 await expect(page.locator('#selection h2')).toHaveText('Sélection');
});
test('démolition différée : stock plein, minimum alimentaire et reprise',async({page})=>{
 const s=world();s.build('warehouse',26,22);const w=s.state.buildings.at(-1)!;w.inventory={wheat:40,iron:0};w.minimumFood=40;await start(page,s.state);
 await tile(page,26,22);await page.getByRole('button',{name:'Démonter',exact:true}).click();await expect(page.locator('#selection')).toContainText('40 blé');await page.getByRole('button',{name:'Planifier le démontage'}).click();await run(page,500);
 expect(await page.evaluate(id=>(window as any).maintenance.simulation.state.buildings.find((b:any)=>b.id===id).demolishing,w.id)).toBe(true);
 await page.clock.resume();await page.reload();await page.waitForFunction(()=>(window as any).maintenance?.sys?.isActive());await tile(page,26,22);await expect(page.getByRole('button',{name:'Annuler le démontage'})).toBeVisible();await page.getByLabel('Réserve alimentaire minimale').focus();await run(page,120000);
 await expect(page.locator('#selection h2')).toHaveText('Sélection');await expect(page.getByLabel('Réserve alimentaire minimale')).toHaveCount(0);
 expect(await page.evaluate(id=>(window as any).maintenance.simulation.state.buildings.some((b:any)=>b.id===id),w.id)).toBe(false);
 expect(await page.evaluate(()=>(window as any).maintenance.simulation.state.wheat)).toBe(140);
});
test('retouche A : interaction complète et protections',async({page})=>{
 const s=world();s.build('inserter',30,24,1,'wheat');const source=s.state.buildings.at(-1)!;expect(s.build('warehouse',30,27)).toBeNull();await start(page,s.state);
 const p=await point(page,30,24);await page.mouse.move(p.x,p.y);await page.keyboard.press('q');await expect(page.locator('#placement-help')).toContainText('Est');await tile(page,32,24);
 const result=await page.evaluate(()=>(window as any).maintenance.simulation.state.buildings.filter((b:any)=>b.type==='inserter'));expect(result).toHaveLength(2);expect(result[1].arm).toMatchObject({direction:1,filter:'wheat',item:null,progress:0});expect(result[1].id).not.toBe(source.id);
 const iron=await page.evaluate(()=>(window as any).maintenance.simulation.state.iron);await tile(page,30,24);expect(await page.evaluate(()=>(window as any).maintenance.simulation.state.iron)).toBe(iron);
 await page.keyboard.press('Escape');await tile(page,30,27);await page.getByLabel('Réserve alimentaire minimale').focus();await page.mouse.move(p.x,p.y);await page.keyboard.press('q');await expect(page.getByRole('button',{name:'Annuler (Échap)'})).toBeHidden();await expect(page.locator('#selection h2')).toContainText('Entrepôt');
 await page.getByLabel('Réserve alimentaire minimale').blur();const h=await point(page,19,19);await page.mouse.move(h.x,h.y);await page.keyboard.press('q');await expect(page.getByRole('button',{name:'Annuler (Échap)'})).toBeHidden();
});
test('retouche B : boucle, jonction et nettoyage de la sélection',async({page})=>{
 const s=world();for(const [x,y,d] of [[26,24,1],[27,24,2],[27,25,3],[26,25,0]])s.buildConveyors([{x,y}],d as 0|1|2|3);s.buildConveyors([{x:25,y:24},{x:26,y:24}]);await start(page,s.state);await tile(page,25,24);await page.clock.runFor(100);
 expect(await page.evaluate(()=>(window as any).maintenance.flowInspection.cells.length)).toBe(5);await expect(page.locator('#flow-hint')).toContainText('Boucle');
 await page.evaluate(()=>(window as any).traceBefore=(window as any).maintenance.flowInspection);await page.clock.runFor(50);expect(await page.evaluate(()=>(window as any).traceBefore===(window as any).maintenance.flowInspection)).toBe(true);
 await page.keyboard.press('Escape');await page.clock.runFor(100);expect(await page.evaluate(()=>(window as any).maintenance.flowInspection)).toBeNull();
});
test('retouche C : cible éloignée, cadrage et nettoyage',async({page})=>{
 const s=world();s.build('warehouse',80,80);const w=s.state.buildings.at(-1)!;s.build('field',23,19);const f=s.state.buildings.at(-1)!;s.setDestination(f.id,w.id);await start(page,s.state);await tile(page,23,19);
 const before=await page.evaluate(()=>{const c=(window as any).maintenance.cameras.main;return {x:c.scrollX,y:c.scrollY,zoom:c.zoom};});
 await page.locator('#destination-list summary').click();await page.locator(`[data-locate="${w.id}"]`).hover();await page.clock.runFor(100);
 expect(await page.evaluate(()=>(window as any).maintenance.highlightedWarehouse)).toBe(w.id);
 expect(await page.evaluate(()=>{const c=(window as any).maintenance.cameras.main;return {x:c.scrollX,y:c.scrollY,zoom:c.zoom};})).toEqual(before);
 expect(await page.evaluate(()=>(window as any).maintenance.interactions.marker.commandBuffer.length)).toBeGreaterThan(0);
 await page.locator(`[data-center-destination="${w.id}"]`).click();await page.clock.runFor(100);
 const camera=await page.evaluate(()=>{const c=(window as any).maintenance.cameras.main;return {x:c.worldView.centerX,y:c.worldView.centerY,zoom:c.zoom};});expect(camera.x).toBeCloseTo(81*32);expect(camera.y).toBeCloseTo(81*32);expect(camera.zoom).toBe(before.zoom);
 expect(await page.evaluate(id=>(window as any).maintenance.simulation.state.buildings.find((b:any)=>b.id===id).destinationId,f.id)).toBe(w.id);
 await page.getByRole('button',{name:'Revenir au cadrage précédent'}).click();await page.clock.runFor(100);
 expect(await page.evaluate(()=>{const c=(window as any).maintenance.cameras.main;return {x:c.scrollX,y:c.scrollY,zoom:c.zoom};})).toEqual(before);
 await page.locator(`[data-locate="${w.id}"]`).hover();await page.getByRole('combobox',{name:'Destination de livraison'}).focus();await page.evaluate(id=>(window as any).maintenance.simulation.demolish(id),w.id);await page.clock.runFor(400);expect(await page.evaluate(()=>(window as any).maintenance.highlightedWarehouse)).toBeNull();
 await page.keyboard.press('Escape');await page.clock.runFor(100);expect(await page.evaluate(()=>(window as any).maintenance.interactions.marker.commandBuffer.length)).toBe(0);
});
