import { test, expect, type Page } from '@playwright/test';
import { solidPng } from './helpers/png';
type Fixture = { width: number; height: number; color: readonly number[] } | null;
async function start(page: Page, images: Record<string,Fixture>) {
  await page.addInitScript(() => {
    if(sessionStorage.getItem('assets-fixture')) return;
    sessionStorage.setItem('assets-fixture','1');
    localStorage.setItem('villaze-v01',JSON.stringify({
      version:3,seed:123,gold:500,wheat:100,iron:0,nextId:10,autoBirth:false,birthClock:0,foodClock:0,taxClock:0,
      shortage:false,famineClock:0,deathClock:0,rescueClock:0,lostCargo:{wheat:0,iron:0},
      buildings:[{id:1,type:'hall',x:18,y:18},{id:4,type:'house',x:15,y:22},{id:5,type:'field',x:23,y:19},{id:6,type:'warehouse',x:26,y:22,inventory:{wheat:0,iron:0}},{id:7,type:'drill',x:24,y:23,stock:0,productionClock:0}],
      deposits:[{id:-1,type:'deposit',x:24,y:23},{id:-2,type:'deposit',x:10,y:12},{id:-3,type:'deposit',x:33,y:6}],
      villagers:[{id:2,kind:'robot',x:18,y:21,fieldId:5,phase:'outbound',path:[],work:0,cargo:0,cargoType:'wheat',deliveryId:null,problem:null,idle:0},{id:3,kind:'human',x:19,y:21,fieldId:5,phase:'outbound',path:[],work:0,cargo:0,cargoType:'wheat',deliveryId:null,problem:null,idle:0}]
    }));
  });
  await page.route('**/src/main.ts*', async route => {
    const response=await route.fetch(); await route.fulfill({response,body:await response.text()+'\nwindow.assetScene=scene;\n'});
  });
  await page.route('**/src/game/asset-renderer.ts*', async route=>{
    const response=await route.fetch(), text=await response.text();
    await route.fulfill({response,body:text.replace(/const files = [\s\S]*?;\n/,`const files = new Set(${JSON.stringify(Object.keys(images))});\n`)});
  });
  await page.route(/\/assets\/.*\.png$/, async route=>{
    const image=images[new URL(route.request().url()).pathname];
    if(!image) {await route.fulfill({status:200,contentType:'image/png',body:Buffer.from('invalid PNG test fixture')});return;}
    await route.fulfill({contentType:'image/png',body:solidPng(image.width,image.height,image.color)});
  });
  await page.goto('/'); await ready(page);
}
async function ready(page: Page) { await page.waitForFunction(()=>(window as any).assetScene?.sys?.isActive() && (window as any).assetScene.buildingKey !== ''); }
async function tile(page: Page,x:number,y:number) {
  const box=(await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x+box.width/2+(x-20)*32+16,box.y+box.height/2+(y-20)*32+16);
}
async function ground(page: Page) {
  return page.evaluate(()=>(window as any).assetScene.assets.terrainData);
}
const green={width:32,height:32,color:[70,130,65,255]};

test('aucun sprite : formes, construction, sélection et anciennes sauvegardes', async ({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await start(page,{});
  expect(await page.evaluate(()=>{const a=(window as any).assetScene.assets;return [a.buildingImages.size,a.workerImages.size,a.terrainChunks.length];})).toEqual([0,0,0]);
  await tile(page,19,19); await expect(page.locator('#selection h2')).toHaveText('Hôtel de ville');
  await page.getByRole('button',{name:'Maison · 40 or'}).click();await tile(page,29,25);
  await expect(page.getByRole('status')).toContainText('construit');
  await page.getByRole('button',{name:'Annuler (Échap)'}).click();await tile(page,29,25);
  await expect(page.locator('#selection h2')).toHaveText('Maison');
  await page.screenshot({path:'test-results/assets-none.png'});
  await page.reload();await ready(page);expect(errors).toEqual([]);
});
test('assets partiels : sprites visibles, proportions, statiques et sélection interpolée', async ({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();
  await start(page,{
    '/assets/buildings/town-hall.png':{width:96,height:96,color:[80,100,170,255]},
    '/assets/buildings/warehouse.png':{width:128,height:64,color:[110,110,110,255]},
    '/assets/characters/robot.png':{width:16,height:32,color:[100,160,210,255]},
    '/assets/characters/villager-idle.png':{width:32,height:128,color:[180,100,90,255]},
    '/assets/buildings/drill-idle.png':green,
    '/assets/resources/wheat-cargo.png':{width:16,height:16,color:[220,180,60,255]},
    '/assets/buildings/drill-active.png':{width:128,height:32,color:[150,170,80,255]},
  });
  expect(await page.evaluate(()=>{
    const a=(window as any).assetScene.assets, warehouse=a.buildingImages.get(6), human=a.workerImages.get(3), robot=a.workerImages.get(2);
    return {count:a.buildingImages.size,house:a.buildingImages.has(4),warehouse:[warehouse.displayWidth,warehouse.displayHeight],human:[human.frame.width,human.frame.height],robot:[robot.displayWidth,robot.displayHeight],mode:human.texture.source[0].scaleMode,active:a.buildingImages.get(7).texture.key,terrain:a.terrainChunks.length};
  })).toEqual({count:3,house:false,warehouse:[64,32],human:[32,32],robot:[16,32],mode:1,active:'villaze:drillActive',terrain:0});
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
  const robot = await page.evaluate(()=>{const s=(window as any).assetScene,i=s.assets.workerImages.get(2),c=s.cameras.main;return {x:(i.x-c.scrollX),y:(i.y-16-c.scrollY)};});
  const box=(await page.locator('canvas').boundingBox())!;await page.mouse.click(box.x+robot.x,box.y+robot.y);
  await expect(page.locator('#selection h2')).toContainText('Robot');
  await page.clock.fastForward(21000);await page.clock.runFor(100);
  expect(await page.evaluate(()=>(window as any).assetScene.assets.buildingImages.get(7).texture.key)).toBe('villaze:drill');
  for(let i=0;i<20 && await page.evaluate(()=>(window as any).assetScene.assets.cargoImages.size===0);i++) { await page.clock.fastForward(1000);await page.clock.runFor(100); }
  expect(await page.evaluate(()=>(window as any).assetScene.assets.cargoImages.size)).toBeGreaterThan(0);
  await page.screenshot({path:'test-results/assets-partial.png'});expect(errors).toEqual([]);
});
test('terrain : variantes fixes au zoom, en déplacement, pendant la simulation et après recharge', async ({page})=>{
  await page.clock.install();
  await start(page,{
    '/assets/terrain/grass.png':green,
    '/assets/terrain/grass-1.png':{width:32,height:32,color:[80,145,75,255]},
    '/assets/terrain/grass-2.png':{width:32,height:32,color:[60,120,55,255]},
    '/assets/terrain/grass-3.png':{width:32,height:32,color:[85,135,65,255]},
  });
  const before=await ground(page);expect(new Set(before.flat())).toEqual(new Set([0,1,2,3]));
  expect(await page.evaluate(()=>['grass','grass1','grass2','grass3'].map(id=>(window as any).assetScene.textures.get('villaze:'+id).source[0].scaleMode))).toEqual([1,1,1,1]);
  const box=(await page.locator('canvas').boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-400);await page.clock.runFor(700);
  await page.keyboard.down('ArrowRight');await page.clock.runFor(500);await page.keyboard.up('ArrowRight');
  await page.clock.fastForward(60000);await page.clock.runFor(100);expect(await ground(page)).toEqual(before);
  await page.screenshot({path:'test-results/assets-terrain.png'});
  await page.reload();await ready(page);expect(await ground(page)).toEqual(before);
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,10000);await page.clock.runFor(1000);

});
test('une variante absente revient à grass, et une image illisible laisse le repli', async ({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await start(page,{'/assets/terrain/grass.png':green,'/assets/terrain/grass-2.png':green,'/assets/buildings/house.png':null});
  expect(new Set((await ground(page)).flat())).toEqual(new Set([0,2]));
  expect(await page.evaluate(()=>(window as any).assetScene.assets.buildingImages.has(4))).toBe(false);expect(errors).toEqual([]);
});

test('terrain complet : cache de rendu stable et performance en vue d’ensemble', async ({page})=>{
  await start(page,{'/assets/terrain/grass.png':green,'/assets/terrain/grass-1.png':green,'/assets/terrain/grass-2.png':green,'/assets/terrain/grass-3.png':green});
  const box=(await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,10000);await page.waitForTimeout(1000);
  const chunks=await page.evaluate(()=>(window as any).assetScene.assets.terrainChunks.length);expect(chunks).toBeGreaterThan(0);expect(chunks).toBeLessThanOrEqual(49);
  const intervals=await page.evaluate(()=>new Promise<number[]>(resolve=>{const values:number[]=[];let last=performance.now();function frame(){const now=performance.now();values.push(now-last);last=now;if(values.length<90)requestAnimationFrame(frame);else resolve(values);}requestAnimationFrame(frame);}));
  intervals.sort((a,b)=>a-b);console.info(`Terrain en cache à zoom minimal : intervalle médian ${intervals[45].toFixed(1)} ms, p95 ${intervals[85].toFixed(1)} ms`);
  const stats=await page.evaluate(()=>{const s=(window as any).assetScene;return {objects:s.children.length,chunks:s.assets.terrainChunks.length};});
  await page.keyboard.down('ArrowLeft');await page.waitForTimeout(400);await page.keyboard.up('ArrowLeft');
  expect(await page.evaluate(()=>(window as any).assetScene.children.length)).toBe(stats.objects);
  await page.screenshot({path:'test-results/assets-overview.png'});
});

for(const invalidMain of [false,true]) test(`terrain sans base ${invalidMain ? 'valide' : 'présente'} : conservation du fond`,async ({page})=>{
  const images: Record<string,Fixture>={'/assets/terrain/grass-1.png':green};
  if(invalidMain) images['/assets/terrain/grass.png']={width:64,height:64,color:[20,20,20,255]};
  await start(page,images);
  expect(await page.evaluate(()=>(window as any).assetScene.assets.terrainChunks.length)).toBe(0);
});
