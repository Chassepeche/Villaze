import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { initialState } from '../src/game/model';
const output='test-results/mining-v044';mkdirSync(output,{recursive:true});
async function start(page:Page,seed:number){
  await page.addInitScript(state=>{if(!sessionStorage.getItem('mining-fixture')){localStorage.setItem('villaze-v01',JSON.stringify(state));sessionStorage.setItem('mining-fixture','1');}},initialState(seed));
  await page.route('**/src/main.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.miningScene=scene;\n'});});
  await page.goto('/');await page.waitForFunction(()=>(window as any).miningScene?.buildingKey);
}
async function view(page:Page,zoom:number,x:number,y:number){
  await page.evaluate(({zoom,x,y})=>{const s=(window as any).miningScene;s.targetZoom=zoom;s.zoomAnchor=null;s.cameras.main.setZoom(zoom).centerOn(x*32,y*32);s.cameras.main.preRender();},{zoom,x,y});
  await page.waitForTimeout(100);
}
async function tile(page:Page,x:number,y:number){
  const box=(await page.locator('canvas').boundingBox())!;
  const p=await page.evaluate(({x,y})=>{const c=(window as any).miningScene.cameras.main;return {x:((x+.5)*32-c.scrollX-c.width/2)*c.zoom+c.width/2,y:((y+.5)*32-c.scrollY-c.height/2)*c.zoom+c.height/2};},{x,y});
  await page.mouse.click(box.x+p.x,box.y+p.y);
}
for(const seed of [17,42,2026])test(`V044 seed ${seed} : répartition, formes rocheuses, or et zoom`,async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,seed);
  const deposits=await page.evaluate(()=>(window as any).miningScene.simulation.state.deposits);
  expect(deposits.filter((d:any)=>d.ore==='gold')).toHaveLength(1);
  await view(page,.2,50,50);await page.screenshot({path:`${output}/seed-${seed}-overview.png`});
  for(const ore of ['iron','gold']){
    const d=deposits.find((d:any)=>d.ore===ore);
    for(const zoom of [.5,1,2,3]){
      await view(page,zoom,d.x+.5,d.y+.5);await tile(page,d.x,d.y);
      await expect(page.locator('#selection')).toContainText(ore==='gold'?'Gisement d’or':'Gisement de fer');
      await page.screenshot({path:`${output}/seed-${seed}-${ore}-zoom-${zoom}.png`});
    }
  }
  await page.evaluate(()=>localStorage.setItem('villaze-v01',JSON.stringify((window as any).miningScene.simulation.state)));
  await page.reload();await page.waitForFunction(()=>(window as any).miningScene?.buildingKey);
  expect(await page.evaluate(()=>(window as any).miningScene.simulation.state.deposits)).toEqual(deposits);expect(errors).toEqual([]);
});
test('V044 or jouable : construction, affectation, livraison entrepôt et reprise',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,42);
  const d=await page.evaluate(()=>{const sim=(window as any).miningScene.simulation;sim.state.gold=1000;sim.state.iron=1000;return sim.state.deposits.find((d:any)=>d.ore==='gold');});
  await view(page,2,d.x+.5,d.y+.5);
  await page.getByRole('button',{name:'Foreuse · 100 or + 20 fer',exact:true}).click();await tile(page,d.x,d.y);
  await page.getByRole('button',{name:'Annuler (Échap)',exact:true}).click();await tile(page,d.x,d.y);
  await expect(page.locator('#selection')).toContainText('Foreuse · Or');await expect(page.locator('#selection')).toContainText('minerai d’or/s');
  await page.getByRole('button',{name:'Entrepôt · 50 or',exact:true}).click();await tile(page,d.x+2,d.y);
  await page.getByRole('button',{name:'Annuler (Échap)',exact:true}).click();await tile(page,d.x,d.y);
  const warehouse=await page.evaluate(()=>(window as any).miningScene.simulation.state.buildings.find((b:any)=>b.type==='warehouse').id);
  await page.getByRole('combobox',{name:'Destination de livraison'}).selectOption(String(warehouse));
  await page.getByRole('button',{name:'Affecter un villageois',exact:true}).click();
  const before=await page.evaluate(()=>(window as any).miningScene.simulation.state.gold);
  await page.evaluate(()=>{const sim=(window as any).miningScene.simulation;for(let i=0;i<2000;i++)sim.step(.1);});
  await expect.poll(()=>page.evaluate(()=>(window as any).miningScene.simulation.state.gold)).toBeGreaterThan(before);
  await page.screenshot({path:`${output}/gold-drill-warehouse.png`});
  const state=await page.evaluate(()=>{const state=(window as any).miningScene.simulation.state;localStorage.setItem('villaze-v01',JSON.stringify(state));return state;});
  await page.reload();await page.waitForFunction(()=>(window as any).miningScene?.buildingKey);
  const restored=await page.evaluate(()=>(window as any).miningScene.simulation.state);
  expect(restored.deposits).toEqual(state.deposits);expect(restored.gold).toBeGreaterThanOrEqual(state.gold);
  expect(restored.buildings.find((b:any)=>b.type==='drill').ore).toBe('gold');expect(errors).toEqual([]);
});
