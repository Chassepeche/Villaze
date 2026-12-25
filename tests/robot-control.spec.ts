import {test,expect,type Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {initialState} from '../src/game/model';
const out='docs/robot-control';mkdirSync(out,{recursive:true});
async function start(page:Page){
 await page.setViewportSize({width:1366,height:900});await page.clock.install();
 await page.addInitScript(state=>{if(sessionStorage.getItem('robot-fixture'))return;localStorage.setItem('villaze-v01',JSON.stringify(state));sessionStorage.setItem('robot-fixture','1');},initialState(17));
 await page.route('**/src/main.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.robotScene=scene;'});});
 await page.goto('/');await page.waitForFunction(()=>(window as any).robotScene?.buildingKey);await page.clock.pauseAt(await page.evaluate(()=>Date.now()+500));
 await page.evaluate(()=>{const s=(window as any).robotScene;s.targetZoom=2;s.cameras.main.setZoom(2).centerOn(21*32,22*32);s.constrainCamera();});await page.clock.runFor(34);
}
async function point(page:Page,x:number,y:number){const box=(await page.locator('canvas').boundingBox())!;const p=await page.evaluate(([x,y])=>{const c=(window as any).robotScene.cameras.main;return {x:((x+.5)*32-c.scrollX-c.width/2)*c.zoom+c.width/2,y:((y+.5)*32-c.scrollY-c.height/2)*c.zoom+c.height/2};},[x,y]);return {x:box.x+p.x,y:box.y+p.y};}
async function click(page:Page,x:number,y:number,button:'left'|'right'='left'){const p=await point(page,x,y);await page.mouse.click(p.x,p.y,{button});}
async function selectRobot(page:Page){const p=await page.evaluate(()=>{const s=(window as any).robotScene;return s.workerPosition(s.simulation.robots[0]);});await click(page,p.x,p.y);await expect(page.locator('#selection h2')).toContainText('Robot');}
async function data(page:Page){return page.evaluate(()=>{const s=(window as any).robotScene,v=s.simulation.robots[0];return {selected:s.selected,x:v.x,y:v.y,command:v.robotCommand??null,phase:v.phase,cargo:v.cargo,work:v.work,wheat:s.simulation.state.wheat,fieldId:v.fieldId,robots:s.simulation.robots.length,camera:[s.cameras.main.scrollX,s.cameras.main.scrollY]};});}
test('sélection, destination, remplacement, désélection, annulation et caméra',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page);await selectRobot(page);
 await expect(page.getByRole('button',{name:'Revenir au mode automatique'})).toBeDisabled();
 const before=(await data(page)).camera;await click(page,24,22,'right');await expect(page.locator('#selection')).toContainText('Commande directe');
 expect((await data(page)).command).toMatchObject({kind:'move',target:{x:24,y:22}});expect((await data(page)).camera).toEqual(before);
 await page.clock.runFor(150);await page.screenshot({path:`${out}/move-selected.png`});const a=await data(page);await click(page,18,24,'right');const b=await data(page);expect([b.x,b.y]).toEqual([a.x,a.y]);expect(b.command).toMatchObject({target:{x:18,y:24}});
 await page.keyboard.press('Escape');expect((await data(page)).selected).toBeNull();expect((await data(page)).command).not.toBeNull();
 await selectRobot(page);await page.getByRole('button',{name:'Revenir au mode automatique'}).click();expect((await data(page)).command).toBeNull();
 await click(page,24,22,'right');const target=(await data(page)).command;
 const p=await point(page,22,23);await page.mouse.move(p.x,p.y);await page.mouse.down({button:'right'});await page.mouse.move(p.x+80,p.y+40,{steps:4});await page.mouse.up({button:'right'});
 expect((await data(page)).command).toEqual(target);expect((await data(page)).camera).not.toEqual(before);
 await page.keyboard.press('Escape');await click(page,25,24,'right');expect((await data(page)).command).toEqual(target);expect(errors).toEqual([]);
});
test('production directe, livraison, sauvegarde et retour automatique',async({page})=>{
 await start(page);await page.evaluate(()=>{const s=(window as any).robotScene;s.simulation.build('field',23,19);});await page.clock.runFor(34);await selectRobot(page);await click(page,24,20,'right');
 await expect(page.locator('#selection')).toContainText('×2,5');await expect(page.locator('#selection')).toContainText('Alimentation : robot exempté');
 await page.clock.fastForward(2200);await page.clock.runFor(100);await expect(page.locator('#selection')).toContainText('Récolte du blé');const working=await data(page);expect(working.phase).toBe('working');expect(working.work).toBeGreaterThan(0);
 await page.screenshot({path:`${out}/harvest-bonus.png`});await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 const saved=await data(page);await page.clock.resume();await page.reload();await page.waitForFunction(()=>(window as any).robotScene?.buildingKey);await page.clock.pauseAt(await page.evaluate(()=>Date.now()+250));
 expect((await data(page)).command).toEqual(saved.command);await selectRobot(page);await page.clock.fastForward(6000);await page.clock.runFor(100);expect((await data(page)).wheat).toBeGreaterThan(4);expect((await data(page)).robots).toBe(1);
 await page.screenshot({path:`${out}/physical-delivery.png`});await page.getByRole('button',{name:'Revenir au mode automatique'}).click();expect((await data(page)).command).toBeNull();await expect(page.locator('#selection')).toContainText('Mode automatique');
});
test('terrain bloqué, commande incompatible, construction et suppression de la cible',async({page})=>{
 await start(page);await page.evaluate(()=>{const s=(window as any).robotScene;s.simulation.build('field',23,19);s.simulation.build('house',23,23);});await page.clock.runFor(34);await selectRobot(page);
 await click(page,24,22,'right');const command=(await data(page)).command;await click(page,24,24,'right');await expect(page.getByRole('status')).toContainText('compatible');expect((await data(page)).command).toEqual(command);
 await page.getByRole('button',{name:'Champ de blé · 25 or'}).click();await click(page,22,24,'right');expect((await data(page)).command).toEqual(command);await page.getByRole('button',{name:'Annuler (Échap)'}).click();
 await selectRobot(page);await click(page,23,19,'right');await page.evaluate(()=>{const s=(window as any).robotScene;s.simulation.demolish(s.simulation.robots[0].fieldId);});await page.clock.runFor(150);expect((await data(page)).command).toBeNull();
});
test('mesure fonctionnelle : premier recrutement sous commande directe',async({page})=>{
 await start(page);await page.evaluate(()=>{const s=(window as any).robotScene;s.simulation.build('field',23,19);});await page.clock.runFor(34);await selectRobot(page);await click(page,24,20,'right');
 let elapsed=0;while(elapsed<60000&&(await data(page)).wheat<12){await page.clock.fastForward(1000);elapsed+=1000;}
 expect(elapsed).toBeLessThan(55000);expect((await data(page)).robots).toBe(1);await click(page,19,19);await expect(page.getByRole('button',{name:'Accueillir · 12 blé'})).toBeEnabled();await page.getByRole('button',{name:'Accueillir · 12 blé'}).click();
 expect(await page.evaluate(()=>(window as any).robotScene.simulation.humans.length)).toBe(1);
 await expect.poll(async()=>{await page.clock.runFor(100);return page.evaluate(()=>{const s=(window as any).robotScene;return s.assets.workerImages.has(s.simulation.humans[0].id);});}).toBe(true);
 await page.clock.runFor(100);await page.screenshot({path:`${out}/first-human.png`});writeFileSync(`${out}/browser-recruitment.json`,JSON.stringify({seed:17,simulationSecondsUntilRecruitmentAvailable:elapsed/1000,robots:1,humansAfterClick:1},null,2)+'\n');
});
